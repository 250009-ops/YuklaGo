import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import type { AgentEvent, AttachedFile, Case, Settings, TariffEntry } from "../shared/types";
import { describeApiError, runAgent } from "./agents/claude";
import { PlanClient } from "./agents/plan";
import { Portal } from "./portal/portal";
import type { PortalMode } from "../shared/types";
import { Engine } from "./agents/engine";
import { detectKind, filePreview } from "./files";
import { Store } from "./store";
import { renderPrintable } from "./printable";
import { parseTariffCsv, TARIFF_TEMPLATE } from "./tools/tariff";

let win: BrowserWindow | null = null;
let pendingTariff: { name: string; entries: TariffEntry[] } | null = null;

const store = new Store(path.join(app.getPath("userData"), "data"), {
  available: () => safeStorage.isEncryptionAvailable(),
  encrypt: (s) => (safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(s) : Buffer.from("plain:" + s)),
  decrypt: (b) => {
    const raw = b.toString();
    if (raw.startsWith("plain:")) return raw.slice(6);
    return safeStorage.decryptString(b);
  },
});

const engine = new Engine(store, (e: AgentEvent) => {
  win?.webContents.send("agent-event", e);
});

// The ED1 page talks to E-IMZO on 127.0.0.1; Chromium's local-network checks would block that.
app.commandLine.appendSwitch("disable-features", "LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults");

const portal = new Portal(store, engine, {
  preloadSite: path.join(__dirname, "preload-site.js"),
  mainWindow: () => win,
});

function samplesDir() {
  return app.isPackaged ? path.join(process.resourcesPath, "samples") : path.join(app.getAppPath(), "samples");
}

function copyIntoCase(c: Case, name: string, data: Buffer): AttachedFile {
  const id = randomUUID();
  const safe = name.replace(/[^\w.\-() ]+/g, "_");
  const dest = path.join(store.filesDir(c.id), `${id.slice(0, 8)}_${safe}`);
  fs.writeFileSync(dest, data);
  const { kind, mime } = detectKind(name);
  return { id, name, path: dest, mime, size: data.length, kind };
}

function mustCase(id: string): Case {
  const c = store.getCase(id);
  if (!c) throw new Error("Case not found");
  return c;
}

function registerIpc() {
  ipcMain.handle("cases:list", () => store.listCases());
  ipcMain.handle("cases:get", (_e, id: string) => store.getCase(id));
  ipcMain.handle("cases:create", (_e, input) => store.newCase(input ?? {}));
  ipcMain.handle("cases:update", async (_e, id: string, patch: Partial<Case>) => {
    const c = mustCase(id);
    if (patch.title !== undefined) c.title = patch.title;
    if (patch.client_id !== undefined) c.client_id = patch.client_id;
    if (patch.regime !== undefined && c.regime !== "KTD" && patch.regime !== "KTD") {
      c.regime = patch.regime;
      c.base_regime = patch.regime;
    }
    if (patch.overrides !== undefined) c.overrides = patch.overrides;
    if (patch.filed_at !== undefined) c.filed_at = patch.filed_at;
    if (c.shipment) await engine.recompute(c);
    return store.saveCase(c);
  });
  ipcMain.handle("cases:correction", (_e, id: string) => engine.createCorrection(id));
  ipcMain.handle("tariff:info", () => {
    const t = store.getTariff();
    return { count: t.entries.length, updated: t.updated };
  });
  ipcMain.handle("tariff:import", async () => {
    const r = await dialog.showOpenDialog(win!, { title: "Import TN VED tariff table (CSV)", properties: ["openFile"], filters: [{ name: "CSV", extensions: ["csv", "txt"] }] });
    if (r.canceled || !r.filePaths[0]) return { count: store.getTariff().entries.length, message: "Cancelled" };
    const { entries, errors } = parseTariffCsv(fs.readFileSync(r.filePaths[0], "utf8"));
    if (entries.length === 0) return { count: store.getTariff().entries.length, message: errors[0] ?? "No rows found." };
    store.saveTariff(entries);
    return { count: entries.length, message: `Imported ${entries.length} rows${errors.length ? `, skipped ${errors.length} (${errors[0]})` : ""}.` };
  });
  ipcMain.handle("tariff:template", async () => {
    const r = await dialog.showSaveDialog(win!, { title: "Save tariff template", defaultPath: path.join(app.getPath("documents"), "yuklago_tariff_template.csv") });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, "\uFEFF" + TARIFF_TEMPLATE);
    return r.filePath;
  });
  ipcMain.handle("tariff:preview", async (_e, src: { text: string; name: string } | null) => {
    let text: string;
    let name: string;
    if (src) {
      text = src.text;
      name = src.name;
    } else {
      const r = await dialog.showOpenDialog(win!, { title: "Choose TN VED tariff table (CSV)", properties: ["openFile"], filters: [{ name: "CSV", extensions: ["csv", "txt"] }] });
      if (r.canceled || !r.filePaths[0]) return null;
      text = fs.readFileSync(r.filePaths[0], "utf8");
      name = path.basename(r.filePaths[0]);
    }
    const { entries, errors } = parseTariffCsv(text);
    pendingTariff = entries.length ? { name, entries } : null;
    return { name, total: entries.length, sample: entries.slice(0, 5), errors: errors.slice(0, 50) };
  });
  ipcMain.handle("tariff:commit", () => {
    if (!pendingTariff) throw new Error("Nothing to import. Choose a CSV first.");
    store.saveTariff(pendingTariff.entries);
    const n = pendingTariff.entries.length;
    pendingTariff = null;
    return { count: n, message: `Tariff table replaced: ${n.toLocaleString("en-US")} codes.` };
  });
  ipcMain.handle("tariff:search", (_e, q: string) => {
    const all = store.getTariff().entries;
    const s = (q || "").replace(/\s/g, "").toLowerCase();
    const rows = s ? all.filter((e) => e.code.startsWith(s.replace(/\D/g, "") || "\u0000") || e.note.toLowerCase().includes(s)) : all;
    return { total: rows.length, rows: rows.slice(0, 300) };
  });
  ipcMain.handle("cases:delete", (_e, id: string) => {
    engine.cancel(id);
    store.deleteCase(id);
  });

  ipcMain.handle("files:pick", async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: "Attach shipment documents",
      properties: ["openFile", "multiSelections"],
      filters: [
        { name: "Documents", extensions: ["pdf", "png", "jpg", "jpeg", "webp", "xlsx", "xls", "csv", "docx", "txt"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    return r.canceled ? [] : r.filePaths;
  });
  ipcMain.handle("files:attach", (_e, caseId: string, paths: string[]) => {
    const c = mustCase(caseId);
    for (const p of paths) c.files.push(copyIntoCase(c, path.basename(p), fs.readFileSync(p)));
    c.demo = false;
    return store.saveCase(c);
  });
  ipcMain.handle("files:attachData", (_e, caseId: string, files: { name: string; data: ArrayBuffer }[]) => {
    const c = mustCase(caseId);
    for (const f of files) c.files.push(copyIntoCase(c, f.name, Buffer.from(f.data)));
    c.demo = false;
    return store.saveCase(c);
  });
  ipcMain.handle("files:remove", (_e, caseId: string, fileId: string) => {
    const c = mustCase(caseId);
    const f = c.files.find((x) => x.id === fileId);
    if (f) fs.rmSync(f.path, { force: true });
    c.files = c.files.filter((x) => x.id !== fileId);
    return store.saveCase(c);
  });
  ipcMain.handle("files:open", (_e, caseId: string, fileId: string) => {
    const f = mustCase(caseId).files.find((x) => x.id === fileId);
    if (f) shell.openPath(f.path);
  });
  ipcMain.handle("files:read", async (_e, caseId: string, fileId: string) => {
    const f = mustCase(caseId).files.find((x) => x.id === fileId);
    return f ? filePreview(f) : null;
  });
  ipcMain.handle("files:samples", (_e, caseId: string) => {
    const c = mustCase(caseId);
    const dir = samplesDir();
    for (const name of fs.readdirSync(dir).sort()) {
      c.files.push(copyIntoCase(c, name, fs.readFileSync(path.join(dir, name))));
    }
    // Demo mode only when there is no key; with a key the real agents read the samples.
    c.demo = !store.aiReady();
    if (c.demo && c.regime !== "KTD") {
      c.regime = "IM40"; // the canned demo data is an import
      c.base_regime = "IM40";
    }
    if (c.title.startsWith("Declaration #")) c.title = "Sample · Brightway kettles";
    return store.saveCase(c);
  });

  ipcMain.handle("agent:chat", (_e, caseId: string, text: string) => {
    engine.chat(caseId, text).catch((err) => console.error(err));
  });
  ipcMain.handle("agent:run", async (_e, caseId: string) => {
    // Validate synchronously so the UI can show the reason, then run in background.
    const c = mustCase(caseId);
    if (c.files.length === 0) throw new Error("Attach the invoice, contract and packing list first.");
    if (!store.aiReady() && !c.demo) throw new Error("Add your Anthropic API key in Settings (or load the sample documents to try demo mode).");
    engine.runPipeline(caseId).catch((err) => console.error(err));
  });
  ipcMain.handle("agent:recalc", async (_e, caseId: string) => {
    const c = mustCase(caseId);
    await engine.recompute(c);
    return store.saveCase(c);
  });
  ipcMain.handle("agent:cancel", (_e, caseId: string) => engine.cancel(caseId));

  ipcMain.handle("export", async (_e, caseId: string, kind: "xml" | "json" | "pdf") => {
    const c = mustCase(caseId);
    const base = (c.declaration?.boxes["7"] || c.title).replace(/[^\w\-]+/g, "_");
    const ext = kind;
    const r = await dialog.showSaveDialog(win!, {
      title: `Export ${kind.toUpperCase()}`,
      defaultPath: path.join(app.getPath("documents"), kind === "xml" ? `${base}-${c.regime === "KTD" ? "KTDXML" : "GTDXML"}.xml` : `${base}.${ext}`),
      filters: [{ name: kind.toUpperCase(), extensions: [ext] }],
    });
    if (r.canceled || !r.filePath) return null;
    if (kind === "xml") fs.writeFileSync(r.filePath, c.xml ?? "");
    if (kind === "json") {
      const { messages: _m, runs: _r, ...rest } = c;
      fs.writeFileSync(r.filePath, JSON.stringify(rest, null, 2));
    }
    if (kind === "pdf") {
      const settings = store.getSettings();
      const client = c.client_id ? store.listClients().find((x) => x.id === c.client_id) ?? null : null;
      const html = renderPrintable(c, settings, client);
      const pw = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
      await pw.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
      const pdf = await pw.webContents.printToPDF({ pageSize: "A4", landscape: false, printBackground: true });
      pw.destroy();
      fs.writeFileSync(r.filePath, pdf);
    }
    const saved = store.getCase(caseId);
    if (saved) {
      saved.exports = [...(saved.exports ?? []), { kind, path: r.filePath, at: new Date().toISOString() }];
      store.saveCase(saved);
      win?.webContents.send("agent-event", { type: "case-updated", case: saved });
    }
    shell.showItemInFolder(r.filePath);
    return r.filePath;
  });

  ipcMain.handle("settings:get", () => store.getSettings());
  ipcMain.handle("settings:save", (_e, patch: Partial<Settings>) => store.saveSettings(patch));
  ipcMain.handle("settings:key", (_e, key: string | null) => {
    store.setApiKey(key);
    return store.getSettings();
  });
  ipcMain.handle("settings:planToken", (_e, token: string | null) => {
    store.setPlanToken(token);
    return store.getSettings();
  });
  ipcMain.handle("settings:testKey", async () => {
    if (store.getSettings().ai_mode === "plan") {
      try {
        const t0 = Date.now();
        const r = await runAgent({ client: new PlanClient(store.getPlanToken()), settings: { ...store.getSettings(), effort: "low" }, model: "haiku", system: "Reply with the single word OK.", messages: [{ role: "user", content: "ping" }] });
        return { ok: true, message: `Claude plan connected (${((Date.now() - t0) / 1000).toFixed(1)} s): ${r.text.trim().slice(0, 40)}` };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : String(e) };
      }
    }
    const key = store.getApiKey();
    if (!key) return { ok: false, message: "No API key saved." };
    try {
      const m = await new Anthropic({ apiKey: key }).models.retrieve(store.getSettings().model);
      return { ok: true, message: `Connected. ${m.display_name} is available.` };
    } catch (e) {
      return { ok: false, message: describeApiError(e) };
    }
  });

  ipcMain.handle("portal:open", (_e, caseId: string) => {
    mustCase(caseId);
    return portal.open(caseId);
  });
  ipcMain.handle("portal:state", () => portal.getState());
  ipcMain.handle("portal:run", (_e, caseId: string, mode: PortalMode, instruction: string | null) => {
    mustCase(caseId);
    if (!["file", "status", "instruct"].includes(mode)) throw new Error("Unknown mode");
    portal.start(caseId, mode, instruction);
  });
  ipcMain.handle("portal:stop", () => portal.stop());
  ipcMain.handle("portal:home", () => portal.home());
  ipcMain.handle("portal:back", () => portal.back());
  ipcMain.on("portal:bounds", (_e, r: { x: number; y: number; width: number; height: number } | null) => portal.setBounds(r));
  ipcMain.handle("portal:reload", () => portal.reload());
  ipcMain.handle("portal:showFile", (_e, p: string) => portal.showFile(p));
  ipcMain.handle("clients:list", () => store.listClients());
  ipcMain.handle("clients:save", (_e, c) => store.saveClient(c));
  ipcMain.handle("clients:delete", (_e, id: string) => store.deleteClient(id));
  ipcMain.handle("open-external", (_e, url: string) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    title: "YuklaGo",
    backgroundColor: "#f8fafc",
    icon: path.join(app.getAppPath(), "build", process.platform === "win32" ? "icon.ico" : "icon.png"),
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      plugins: true, // built-in PDF viewer for the source document pane
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, "..", "renderer", "index.html"));
}

// One YukLaGo at a time: a second launch focuses the open window instead of opening another.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
}

app.whenReady().then(() => {
  if (!app.hasSingleInstanceLock()) return;
  // Local test mode: if the app was started with the owner's plan token in the environment,
  // keep it (OS-encrypted) so later launches from the shortcut work too.
  if (store.getSettings().ai_mode === "plan" && process.env.CLAUDE_CODE_OAUTH_TOKEN) {
    const fromEnv = process.env.CLAUDE_CODE_OAUTH_TOKEN;
    delete process.env.CLAUDE_CODE_OAUTH_TOKEN;
    if (store.getPlanToken() !== fromEnv) store.setPlanToken(fromEnv);
  }
  registerIpc();
  createWindow();
  app.on("activate", () => {
    if (!win || win.isDestroyed()) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
