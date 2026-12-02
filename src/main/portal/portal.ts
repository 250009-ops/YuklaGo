// The ED1 portal (ed1.customs.uz) inside YukLaGo, and the browser agent that works in it.
//
// One window: the portal on the left, YukLaGo's agent panel on the right. The declarant
// logs in with E-IMZO themselves; the agent starts only when they press a button. While
// the agent works, E-IMZO on this computer is locked (network + page level) and every
// click is checked by guard.ts, so the agent can prepare and validate a declaration but
// can never sign or submit it. It ends on the ready-to-sign screen and hands back control.

import { BrowserWindow, WebContentsView, ipcMain, session, shell, type Session, type WebContents } from "electron";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Case, PortalEvent, PortalLogEntry, PortalMode, PortalState, Settings } from "../../shared/types";
import { AgentError, describeApiError, runAgent, type ClientTool, type ToolResultContent } from "../agents/claude";
import type { Engine } from "../agents/engine";
import type { Store } from "../store";
import { afterTypeScript, domClickScript, elementScript, errorsScript, fileInputScript, focusScript, selectScript, snapshotScript, textScript } from "./dom";
import { agentMayOpen, clickBlockReason, fillBlockReason, isLocalHost, PORTAL_HOME, type ElementFacts } from "./guard";
import { ED1_PROMPT } from "./prompt";

const PARTITION = "persist:ed1";
const SITE_MIN_W = 1440;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const CASE_TOOL_LABEL: Record<string, string> = {
  get_case: "Read the declaration in YukLaGo",
  update_item: "Corrected a goods item in YukLaGo",
  set_item_code_and_rates: "Corrected an HS code and rates in YukLaGo",
  set_case_values: "Corrected declaration values in YukLaGo",
  read_xml: "Read YukLaGo's XML",
  regenerate_xml: "Rebuilt the XML",
  read_download: "Read the file saved from ED1",
};
const now = () => new Date().toISOString();

const HandOverSchema = z.object({
  outcome: z
    .enum(["ready_to_sign", "needs_declarant", "validated_clean", "blocked", "info"])
    .describe("ready_to_sign: draft uploaded and checked, waiting on the sign screen. needs_declarant: login or a decision only a person can make. validated_clean: checked with no errors but not on the sign screen. blocked: could not continue. info: a read-only answer (status, balance)."),
  headline: z.string().describe("3 to 6 words, the outcome, e.g. \"Sign in required\" or \"Draft checked, 2 errors left\"."),
  summary: z.string().describe("One or two short sentences for the declarant. Say what is true now; never list what you did not do."),
  details: z.string().optional().describe("Optional extra observations (counts, page names). Shown collapsed. Keep under 60 words."),
  edits_made: z.array(z.string()).describe("Every change you made to the case or to the ED1 form, one line each. Empty if none."),
  remaining_errors: z.array(z.string()).describe("ED1 validation messages still showing, verbatim. Empty if none."),
  next_step_for_declarant: z.string().describe("The one thing the declarant should do now."),
});

export class Portal {
  private win: BrowserWindow | null = null;
  private siteZoom = 1;
  private site: WebContentsView | null = null;
  private ses: Session | null = null;
  private driving = false;
  private quietBlocks = 0;
  private agentEscAt = 0;
  private abort: AbortController | null = null;
  private state: PortalState = { open: false, caseId: null, url: "", title: "", phase: "idle", mode: null, log: [], result: null, downloads: [] };

  constructor(
    private store: Store,
    private engine: Engine,
    private paths: { preloadSite: string; mainWindow: () => BrowserWindow | null },
  ) {
    ipcMain.on("ylg:portal:driving?", (e) => {
      e.returnValue = this.driving;
    });
    ipcMain.on("ylg:portal:blocked", (_e, what: string) => {
      if (String(what).startsWith("SIGN ")) this.log("guard", "Stopped a signing request to E-IMZO. Signing is yours: take over to sign.");
      else this.quietBlocks++;
    });
    // Esc in the portal (from the declarant, not from the agent's own key presses) takes over.
    ipcMain.on("ylg:portal:takeover", () => {
      if (this.state.phase !== "working" || Date.now() - this.agentEscAt < 800) return;
      this.log("info", "You took over (Esc).");
      this.stop();
    });
  }

  // ------------------------------------------------------------------ view
  /** Attaches the live ed1.customs.uz view to the main YukLaGo window. It stays hidden until the
   *  renderer reports where its canvas is (setBounds), so it never floats over other screens. */
  open(caseId: string) {
    const win = this.paths.mainWindow();
    if (!win || win.isDestroyed()) throw new Error("The YukLaGo window is not open.");
    if (this.state.caseId !== caseId && this.state.phase !== "working") {
      this.state.result = null;
    }
    this.state.caseId = caseId;
    if (this.site && this.win === win && !this.site.webContents.isDestroyed()) {
      this.push();
      return this.state;
    }
    this.win = win;
    const ses = this.session();
    this.site = new WebContentsView({
      webPreferences: { session: ses, preload: this.paths.preloadSite, contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInSubFrames: true },
    });
    this.site.setVisible(false);
    this.site.setBackgroundColor("#ffffff");
    win.contentView.addChildView(this.site);
    win.on("closed", () => {
      this.stop();
      this.win = this.site = null;
      this.state.open = false;
    });

    const wc = this.site.webContents;
    const onNav = () => {
      this.state.url = wc.getURL();
      this.state.title = wc.getTitle();
      this.state.canGoBack = wc.navigationHistory.canGoBack();
      this.push();
      this.syncDriving();
    };
    wc.on("did-navigate", onNav);
    wc.on("did-navigate-in-page", onNav);
    wc.on("page-title-updated", onNav);
    wc.on("did-start-loading", () => {
      this.state.loading = true;
      this.push();
    });
    wc.on("did-stop-loading", () => {
      this.state.loading = false;
      this.push();
    });
    wc.on("did-frame-finish-load", () => this.syncDriving());
    for (const ev of ["dom-ready", "did-navigate", "did-finish-load"] as const) wc.on(ev as "dom-ready", () => this.site?.webContents.setZoomFactor(this.siteZoom));
    // No pop-up windows: portal and login links open in the same embedded view; other sites go to the system browser.
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\/([a-z0-9-]+\.)*(customs\.uz|egov\.uz|e-imzo\.uz|soliq\.uz|didox\.uz|uzex\.uz)\//i.test(url)) wc.loadURL(url).catch(() => undefined);
      else if (/^https?:\/\//i.test(url)) shell.openExternal(url);
      return { action: "deny" };
    });
    wc.loadURL(PORTAL_HOME).catch(() => undefined);
    this.state.open = true;
    this.log("info", "Opened ed1.customs.uz. Log in with E-IMZO, then pick a task in the panel.");
    return this.state;
  }

  /** The renderer's canvas rectangle in window DIPs, or null to hide the view. */
  setBounds(r: { x: number; y: number; width: number; height: number } | null) {
    if (!this.site || !this.win || this.win.isDestroyed()) return;
    if (!r || r.width < 50 || r.height < 50) {
      this.site.setVisible(false);
      return;
    }
    const zf = this.win.webContents.getZoomFactor() || 1;
    const b = { x: Math.round(r.x * zf), y: Math.round(r.y * zf), width: Math.round(r.width * zf), height: Math.round(r.height * zf) };
    this.site.setBounds(b);
    // ED1 is laid out for ~1440px; zoom it out on narrower space instead of scrolling sideways.
    const z = Math.min(1, Math.max(0.6, b.width / SITE_MIN_W));
    if (Math.abs(z - this.siteZoom) > 0.005) {
      this.siteZoom = z;
      this.site.webContents.setZoomFactor(z);
    }
    this.site.setVisible(true);
  }

  back() {
    const h = this.site?.webContents.navigationHistory;
    if (h?.canGoBack()) h.goBack();
  }

  private session() {
    if (this.ses) return this.ses;
    const ses = session.fromPartition(PARTITION);
    // E-IMZO listens on 127.0.0.1 (wss :64443, ws :64646) with its own local certificate.
    ses.setCertificateVerifyProc((req, cb) => cb(isLocalHost(`https://${req.hostname}/`) ? 0 : -3));
    // Lets the portal page talk to E-IMZO on this computer (Chromium's local-network permission).
    const trusted = (origin: string) => /^https:\/\/([a-z0-9-]+\.)*(customs\.uz|egov\.uz|e-imzo\.uz)(:\d+)?$/i.test(origin.replace(/\/$/, ""));
    ses.setPermissionRequestHandler((_wc, permission, cb, details) => {
      const origin = (details as { requestingUrl?: string }).requestingUrl ?? "";
      let o = "";
      try {
        o = new URL(origin).origin;
      } catch {
        o = "";
      }
      cb(trusted(o) && !["media", "geolocation", "midi", "midiSysex", "openExternal"].includes(permission));
    });
    ses.setPermissionCheckHandler((_wc, _permission, origin) => trusted(origin));
    // The network-level lock: no request reaches E-IMZO while the agent is working.
    ses.webRequest.onBeforeRequest({ urls: ["<all_urls>"] }, (d, cb) => {
      if (this.driving && isLocalHost(d.url)) {
        // ED1 polls E-IMZO in the background; dropping those quietly is the normal case.
        this.quietBlocks++;
        return cb({ cancel: true });
      }
      cb({});
    });
    ses.on("will-download", (_e, item) => {
      const caseId = this.state.caseId;
      if (!caseId) return;
      const dir = path.join(this.store.caseDir(caseId), "ed1-downloads");
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}_${item.getFilename().replace(/[^\w.\-() ]+/g, "_")}`);
      item.setSavePath(file);
      item.once("done", (_ev, st) => {
        if (st !== "completed") return this.log("warn", `Download ${item.getFilename()} ${st}.`);
        const analysis = /\.xml$/i.test(file) ? analyseXml(file, this.store.getCase(caseId)?.xml ?? null) : null;
        this.state.downloads.unshift({ name: path.basename(file), path: file, at: now(), analysis });
        this.log("result", `Saved ${path.basename(file)} to the case folder.${analysis ? ` ${analysis}` : ""}`);
      });
    });
    this.ses = ses;
    return ses;
  }

  private syncDriving() {
    const send = (wc: WebContents | undefined) => {
      try {
        wc?.mainFrame.framesInSubtree.forEach((f) => f.send("ylg:portal:driving", this.driving));
      } catch {
        /* frame gone */
      }
    };
    send(this.site?.webContents);
    for (const w of BrowserWindow.getAllWindows()) if (w.webContents.session === this.ses) send(w.webContents);
  }

  private setDriving(v: boolean) {
    this.driving = v;
    this.syncDriving();
  }

  // ------------------------------------------------------------------ state
  getState() {
    return this.state;
  }
  private push() {
    this.emit({ type: "state", state: this.state });
  }
  private emit(ev: PortalEvent) {
    try {
      const w = this.paths.mainWindow();
      if (w && !w.isDestroyed()) w.webContents.send("portal-event", ev);
    } catch {
      /* closed */
    }
  }
  private log(kind: PortalLogEntry["kind"], text: string, tech = false) {
    const entry: PortalLogEntry = { kind, text, at: now(), ...(tech ? { tech: true } : {}) };
    this.state.log.push(entry);
    if (this.state.log.length > 400) this.state.log.splice(0, this.state.log.length - 400);
    this.emit({ type: "log", entry });
  }

  home() {
    this.site?.webContents.loadURL(PORTAL_HOME).catch(() => undefined);
  }
  reload() {
    this.site?.webContents.reload();
  }
  showFile(p: string) {
    if (this.state.downloads.some((d) => d.path === p)) shell.showItemInFolder(p);
  }

  stop() {
    this.abort?.abort();
    this.setDriving(false);
  }

  // ------------------------------------------------------------------ agent
  start(caseId: string, mode: PortalMode, instruction: string | null) {
    if (this.state.phase === "working") throw new Error("The agent is already working.");
    if (!this.site) throw new Error("Open the ED1 tab first.");
    const c = this.store.getCase(caseId);
    if (!c) throw new Error("Case not found");
    if (mode === "file" && !c.xml) throw new Error("Run the agents on this declaration first, so there is an XML to upload.");
    const client = this.engine.aiClient();
    if (!client) throw new Error("Set up Claude in Settings first (API key or local test mode).");
    const settings = this.store.getSettings();
    this.state = { ...this.state, caseId, phase: "working", mode, result: null };
    // Checks above throw to the caller; the work itself runs in the background.
    void this.work(c, client, settings, mode, instruction);
  }

  private async work(c: Case, client: NonNullable<ReturnType<Engine["aiClient"]>>, settings: Settings, mode: PortalMode, instruction: string | null) {
    const caseId = c.id;
    if (!this.site) return;
    this.abort = new AbortController();
    const signal = this.abort.signal;
    this.setDriving(true);
    this.push();
    this.quietBlocks = 0;
    this.log("info", mode === "file" ? "Started: upload, check and fix the declaration" : mode === "status" ? "Started: clearance status and balance (read-only)" : `Started: ${instruction}`);

    // 1-second pre-flight: cabinet tasks need a logged-in ED1 session.
    if (mode !== "instruct") {
      const t0 = Date.now();
      const login = await Promise.race([this.loginState().catch(() => "unknown" as const), sleep(6000).then(() => "unknown" as const)]);
      this.log("info", `Login check: ${login} (${Date.now() - t0} ms)`, true);
      if (login === "logged_out") {
        this.log("result", "Not logged in to ED1. Stopped right away.");
        this.state.result = {
          outcome: "needs_declarant",
          headline: { en: "Sign in required", uz: "Kirish kerak", ru: "Нужен вход" }[settings.language] ?? "Sign in required",
          summary:
            {
              en: "Balance, statuses and filing need a logged-in ED1 cabinet. Log in with E-IMZO, then press Continue.",
              uz: "Balans, holatlar va topshirish uchun ED1 kabinetiga kirilgan bo‘lishi kerak. E-IMZO bilan kiring, so‘ng «Davom etish»ni bosing.",
              ru: "Для баланса, статусов и подачи нужен вход в кабинет ED1. Войдите через E-IMZO и нажмите «Продолжить».",
            }[settings.language] ?? "",
          edits_made: [],
          remaining_errors: [],
          next_step_for_declarant: { en: "Log in with E-IMZO (КАБИНЕТГА КИРИШ).", uz: "E-IMZO bilan kiring (КАБИНЕТГА КИРИШ).", ru: "Войдите через E-IMZO (КАБИНЕТГА КИРИШ)." }[settings.language] ?? "",
          needs_login: true,
          mode,
          at: now(),
        };
        this.setDriving(false);
        this.abort = null;
        this.state.phase = "idle";
        this.state.mode = null;
        this.push();
        return;
      }
    }

    const xmlFile = mode === "status" ? null : this.writeXml(c);
    const tools = this.tools(caseId, mode, settings, signal);
    const goal =
      mode === "file"
        ? `Goal: file this declaration as a draft on ED1 and get it to zero validation errors, then stop on the screen where the declarant signs.\n\n1. Find Electronic declaration (Товарларни электрон декларациялаш / Электронное декларирование товаров) and create or open a draft.\n2. Load the XML with upload_file(file="declaration_xml") through the page's XML import/upload control. Only if ED1 has no XML import, fill the form fields directly.\n3. Attach the supporting documents with upload_file where ED1 asks for them.\n4. Press ED1's check/validate button (Проверить / Текшириш / Tekshirish), read_errors, fix, and check again. Up to 6 rounds.\n5. submit_result when there are no errors (or you cannot fix the rest).`
        : mode === "status"
          ? `Goal (READ-ONLY): find the clearance status of this company's declarations (БЮДларнинг божхона расмийлаштируви жараёнидаги ҳолати / статус ГТД) and the customs payment balance or reconciliation act (лицевой счёт, сальдо, акт сверки). Report what you find. Do not change anything.`
          : `Goal from the declarant: ${instruction}`;
    const files = [
      xmlFile ? `- declaration_xml: ${path.basename(xmlFile)} (YukLaGo's ${c.regime === "KTD" ? "KTDXML" : "GTDXML"}, UTF-8)` : "",
      ...c.files.map((f) => `- ${f.id}: ${f.name}`),
    ].filter(Boolean);
    const brief = `${goal}\n\nDeclaration in YukLaGo: "${c.title}", regime ${c.regime}${c.shipment?.invoice.number ? `, invoice ${c.shipment.invoice.number}` : ""}${c.payments ? `, payments ${Math.round(c.payments.grand_total_uzs).toLocaleString("en-US")} UZS` : ""}, ${c.issues.filter((i) => i.severity === "error").length} open errors in YukLaGo.\nFiles you can upload:\n${files.join("\n") || "(none)"}\n\nCurrent page: ${this.site.webContents.getURL()}
Write your submit_result report in ${{ en: "English", uz: "Uzbek (Latin script)", ru: "Russian" }[settings.language] ?? "English"}. Keep it short: a 3-6 word headline and one or two sentences. Never list what you did not do.`;

    try {
      const r = await runAgent({
        client,
        settings: { ...settings, effort: "medium" },
        model: settings.fast_model || settings.model,
        system: ED1_PROMPT,
        messages: [{ role: "user", content: brief }],
        tools,
        submit: { description: "Hand control back to the declarant with your report.", schema: HandOverSchema },
        maxTurns: 90,
        timeoutMs: 30 * 60_000,
        signal,
        onLog: (e) => {
          if (e.kind === "tool") {
            const name = e.text.match(/^(\w+)\(/)?.[1] ?? "";
            if (CASE_TOOL_LABEL[name]) this.log("tool", CASE_TOOL_LABEL[name]);
            this.log("tool", e.text, true);
          } else if (e.kind === "warn") this.log("warn", e.text, /failed:|schema/.test(e.text));
          else this.log(e.kind === "result" ? "result" : "tool", e.text, true);
        },
      });
      const h = r.result!;
      this.state.result = { ...h, needs_login: h.outcome === "needs_declarant" && /log ?in|e-imzo|кириш|войд|вход|kiring/i.test(`${h.summary} ${h.next_step_for_declarant}`), mode, at: now() };
      this.log("result", `Finished: ${h.headline}`);
      this.note(caseId, `**ED1 agent · ${h.headline}**\n\n${h.summary}${h.edits_made.length ? `\n\nChanges:\n${h.edits_made.map((e) => `- ${e}`).join("\n")}` : ""}${h.remaining_errors.length ? `\n\nStill showing on ED1:\n${h.remaining_errors.map((e) => `- ${e}`).join("\n")}` : ""}\n\n**Next:** ${h.next_step_for_declarant}`);
    } catch (e) {
      const msg = signal.aborted ? "Stopped. You have control." : e instanceof AgentError ? e.message : describeApiError(e);
      this.log(signal.aborted ? "info" : "warn", msg);
      this.state.result = { outcome: signal.aborted ? "needs_declarant" : "blocked", headline: signal.aborted ? "You have control" : "Could not finish", summary: msg, edits_made: [], remaining_errors: [], next_step_for_declarant: "Continue on the portal yourself, or start the agent again.", mode, at: now() };
    } finally {
      this.setDriving(false);
      this.abort = null;
      this.state.phase = "idle";
      this.state.mode = null;
      this.push();
      if (this.quietBlocks) this.log("info", `Kept E-IMZO locked while working (${this.quietBlocks} background request${this.quietBlocks === 1 ? "" : "s"} from ED1 held back).`, true);
      this.log("info", "You have control. E-IMZO is unlocked.");
      this.win?.focus();
    }
  }

  /** Logged out when the page offers "log in to the cabinet" and nothing that looks like a logged-in user menu. */
  private async loginState(): Promise<"logged_in" | "logged_out" | "unknown"> {
    const wc = this.site?.webContents;
    if (!wc) return "unknown";
    // Asked through the page's preload, which answers at once even while ED1 is still loading.
    const id = randomUUID();
    return new Promise((resolve) => {
      const done = (v: "logged_in" | "logged_out" | "unknown") => {
        ipcMain.removeListener("ylg:portal:logina", on);
        clearTimeout(timer);
        resolve(v);
      };
      const on = (_e: unknown, rid: string, v: "logged_in" | "logged_out" | "unknown") => rid === id && done(v);
      const timer = setTimeout(() => done("unknown"), 2500);
      ipcMain.on("ylg:portal:logina", on);
      wc.send("ylg:portal:loginq", id);
    });
  }

  private note(caseId: string, text: string) {
    const x = this.store.getCase(caseId);
    if (!x) return;
    x.messages.push({ id: randomUUID(), role: "assistant", text, at: now() });
    this.store.saveCase(x);
  }

  private writeXml(c: Case) {
    const dir = path.join(this.store.caseDir(c.id), "ed1");
    fs.mkdirSync(dir, { recursive: true });
    const name = `${(c.declaration?.boxes["7"] || c.title).replace(/[^\w\-]+/g, "_").slice(0, 60)}-${c.regime === "KTD" ? "KTDXML" : "GTDXML"}.xml`;
    const file = path.join(dir, name);
    fs.writeFileSync(file, c.xml ?? "", "utf8");
    return file;
  }

  // ------------------------------------------------------------------ tools
  private tools(caseId: string, mode: PortalMode, settings: Settings, signal: AbortSignal): ClientTool[] {
    const wc = () => {
      if (signal.aborted) throw new Error("Stopped by the declarant.");
      if (!this.site || this.site.webContents.isDestroyed()) throw new Error("The ED1 window was closed.");
      return this.site.webContents;
    };
    const exec = <T>(js: string): Promise<T> => wc().executeJavaScript(js, true) as Promise<T>;
    const settle = async () => {
      await sleep(500);
      for (let i = 0; i < 60 && wc().isLoading(); i++) await sleep(250);
      await sleep(250);
    };
    const where = () => `Now on: ${wc().getTitle()} (${wc().getURL()})`;
    const facts = async (ref: number) => {
      const f = await exec<{ facts: ElementFacts; x: number; y: number; onTop: boolean } | null>(elementScript(ref));
      if (!f) throw new Error(`Element [${ref}] is not on the page any more. Call read_page again.`);
      return f;
    };
    // The visible agent cursor: glide to the element, show what is about to happen, then act.
    const point = async (f: { x: number; y: number; w?: number; h?: number }, label: string, click = false) => {
      try {
        wc().send("ylg:portal:cursor", { x: f.x, y: f.y, w: f.w, h: f.h, label, click });
      } catch {
        /* view gone */
      }
      await sleep(click ? 380 : 320);
    };
    const short = (t: string, n = 40) => (t.length > n ? t.slice(0, n - 1) + "…" : t);
    const say = (t: string) => this.log("tool", t);
    const blocked = (why: string) => {
      this.log("guard", why);
      return `BLOCKED: ${why} Do not try another way. Finish with submit_result and tell the declarant this step is theirs.`;
    };
    const ref = z.number().int().positive().describe("Element number from the latest read_page");

    const browser: ClientTool[] = [
      {
        name: "read_page",
        description: "Outline of the current ED1 page: URL, title, headings and every visible control with a [number]. Numbers change after each call; always use the latest.",
        schema: z.object({ filter: z.string().optional().describe("Only list controls whose description contains this text") }),
        run: async ({ filter }) => {
          say(filter ? `Looking for "${short(filter)}" on the page` : "Looking at the page");
          const s = await exec<{ url: string; title: string; headings: string[]; elements: string[] }>(snapshotScript(filter ?? null));
          return `URL: ${s.url}\nTitle: ${s.title}\nHeadings: ${s.headings.join(" | ") || "-"}\nControls (${s.elements.length}):\n${s.elements.join("\n") || "(none)"}`;
        },
      },
      {
        name: "read_text",
        description: "The visible text of the page (tables, messages, statuses).",
        schema: z.object({ max_chars: z.number().int().min(500).max(30000).optional() }),
        run: async ({ max_chars }) => {
          say("Reading the page");
          return (await exec<string>(textScript(max_chars ?? 8000))) || "(no text)";
        },
      },
      {
        name: "read_errors",
        description: "Validation and error messages currently shown by ED1 (red text, alerts, invalid fields). Use after every check.",
        schema: z.object({}),
        run: async () => {
          const errs = await exec<string[]>(errorsScript());
          this.log(errs.length ? "result" : "tool", errs.length ? `ED1 shows ${errs.length} message(s)` : "ED1 shows no errors");
          return errs.length ? errs.map((e, i) => `${i + 1}. ${e}`).join("\n") : "No error messages visible.";
        },
      },
      {
        name: "screenshot",
        description: "A picture of the portal as the declarant sees it. Use when the outline is unclear.",
        schema: z.object({}),
        run: async (): Promise<ToolResultContent[]> => {
          say("Taking a look at the screen");
          const img = await wc().capturePage();
          const size = img.getSize();
          const small = size.width > 1280 ? img.resize({ width: 1280 }) : img;
          return [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: small.toJPEG(70).toString("base64") } },
            { type: "text", text: where() },
          ];
        },
      },
      {
        name: "navigate",
        description: "Open a page on https://ed1.customs.uz. Other sites are not allowed.",
        schema: z.object({ url: z.string() }),
        run: async ({ url }) => {
          const full = url.startsWith("/") ? new URL(url, PORTAL_HOME).toString() : url;
          if (!agentMayOpen(full)) return blocked(`The agent may only open pages on ed1.customs.uz (asked for ${full}).`);
          say(`Opening ${new URL(full).pathname.replace(/\/$/, "") || "the ED1 home page"}`);
          await wc().loadURL(full).catch(() => undefined);
          await settle();
          return where();
        },
      },
      {
        name: "go_back",
        description: "Go back one page.",
        schema: z.object({}),
        run: async () => {
          say("Going back");
          if (wc().navigationHistory.canGoBack()) wc().navigationHistory.goBack();
          await settle();
          return where();
        },
      },
      {
        name: "click",
        description: "Click a control by its number. Sign, submit, send and register controls are refused.",
        schema: z.object({ ref }),
        run: async ({ ref: n }) => {
          const f = await facts(n);
          const why = clickBlockReason(f.facts);
          if (why) return blocked(why);
          const what = short(f.facts.text || f.facts.value || f.facts.title || f.facts.ariaLabel || f.facts.label || f.facts.tag);
          say(`Clicked "${what}"`);
          await point(f, `Clicking "${what}"`, true);
          if (f.onTop) {
            const w = wc();
            // Element coordinates are CSS pixels; input events use view pixels, so apply the page zoom.
            const z = w.getZoomFactor() || 1;
            const x = Math.round(f.x * z);
            const y = Math.round(f.y * z);
            w.sendInputEvent({ type: "mouseMove", x, y });
            w.sendInputEvent({ type: "mouseDown", x, y, button: "left", clickCount: 1 });
            w.sendInputEvent({ type: "mouseUp", x, y, button: "left", clickCount: 1 });
          } else {
            await exec(domClickScript(n));
          }
          await settle();
          return `Clicked [${n}] "${f.facts.text || f.facts.value || f.facts.title || f.facts.ariaLabel || f.facts.tag}". ${where()}`;
        },
      },
      {
        name: "fill",
        description: "Type a value into a text field or text area (replaces what is there). Password and PIN fields are refused.",
        schema: z.object({ ref, value: z.string() }),
        run: async ({ ref: n, value }) => {
          const f = await facts(n);
          const why = fillBlockReason(f.facts);
          if (why) return blocked(why);
          const field = short(f.facts.label || f.facts.name || f.facts.ariaLabel || "a field");
          say(`Typed into "${field}"`);
          await point(f, `Typing into "${field}"`, true);
          await exec(focusScript(n));
          if (value) wc().insertText(value);
          else {
            wc().sendInputEvent({ type: "keyDown", keyCode: "Backspace" });
            wc().sendInputEvent({ type: "keyUp", keyCode: "Backspace" });
          }
          const reads = await exec<string | null>(afterTypeScript(n));
          await sleep(200);
          return `Field [${n}] "${f.facts.label || f.facts.name}" now reads: ${JSON.stringify(reads)}`;
        },
      },
      {
        name: "select",
        description: "Choose an option in a native dropdown (by value or visible text). For custom dropdowns, click them and then click the option.",
        schema: z.object({ ref, value: z.string() }),
        run: async ({ ref: n, value }) => {
          const f = await facts(n).catch(() => null);
          if (f) await point(f, `Choosing "${short(value)}"`, true);
          say(`Chose "${short(value)}"`);
          const r = await exec<{ ok: boolean; error?: string; chosen?: string }>(selectScript(n, value));
          if (!r.ok) throw new Error(r.error);
          await settle();
          return `Selected ${r.chosen}.`;
        },
      },
      {
        name: "press_key",
        description: "Press a key in the focused field.",
        schema: z.object({ key: z.enum(["Enter", "Tab", "Escape", "ArrowDown", "ArrowUp", "Space", "PageDown", "PageUp"]) }),
        run: async ({ key }) => {
          if (key === "Enter" || key === "Space") {
            const active = await exec<ElementFacts | null>(`(() => { const el = document.activeElement; if (!el || el === document.body) return null; const form = el.form || el.closest("form"); const btns = form ? Array.from(form.querySelectorAll("button,input[type=submit]")).map((b) => (b.innerText || b.value || "")).join(" ") : ""; return { tag: el.tagName.toLowerCase(), type: el.type || "", text: (el.innerText || "").slice(0, 200), value: "", title: el.title || "", ariaLabel: el.getAttribute("aria-label") || "", id: el.id || "", name: el.name || "", onclick: el.getAttribute("onclick") || "", href: el.getAttribute("href") || "", formAction: form ? form.getAttribute("action") || "" : "", ancestorText: btns.slice(0, 300), label: "" }; })()`);
            const why = active ? clickBlockReason(active) : null;
            if (why) return blocked(why);
          }
          if (key === "Escape") this.agentEscAt = Date.now();
          const code = key === "Space" ? "Space" : key;
          wc().sendInputEvent({ type: "keyDown", keyCode: code });
          if (key === "Space") wc().sendInputEvent({ type: "char", keyCode: " " });
          wc().sendInputEvent({ type: "keyUp", keyCode: code });
          await settle();
          return `Pressed ${key}. ${where()}`;
        },
      },
      {
        name: "wait",
        description: "Wait for the page (up to 15 seconds).",
        schema: z.object({ seconds: z.number().min(0.5).max(15) }),
        run: async ({ seconds }) => {
          say("Waiting for the page");
          await sleep(seconds * 1000);
          return where();
        },
      },
    ];
    if (mode === "status") return browser;

    const fileIds = () => {
      const c = this.store.getCase(caseId);
      return new Map<string, string>([...(c?.files ?? []).map((f) => [f.id, f.path] as [string, string])]);
    };
    const filing: ClientTool[] = [
      {
        name: "upload_file",
        description: 'Put one of the case files into a file input: "declaration_xml" for YukLaGo\'s XML, or an attached document id from the brief. No other files can be uploaded.',
        schema: z.object({ ref, file: z.string() }),
        run: async ({ ref: n, file }) => {
          const c = this.store.getCase(caseId);
          if (!c) throw new Error("Case not found");
          const p = file === "declaration_xml" ? this.writeXml(c) : fileIds().get(file);
          if (!p) return blocked(`"${file}" is not one of this case's files.`);
          const uf = await facts(n).catch(() => null);
          const fname = file === "declaration_xml" ? "the declaration XML" : path.basename(p);
          if (uf) await point(uf, file === "declaration_xml" ? "Uploading XML" : `Uploading ${short(fname, 30)}`, true);
          say(`Uploaded ${fname}`);
          const r = await exec<{ ok: boolean; error?: string; accept?: string }>(fileInputScript(n));
          if (!r.ok) throw new Error(r.error);
          const w = wc();
          const dbg = w.debugger;
          const attached = dbg.isAttached();
          if (!attached) dbg.attach("1.3");
          try {
            const { result } = await dbg.sendCommand("Runtime.evaluate", { expression: "window.__ylgUpload" });
            if (!result?.objectId) throw new Error("Could not reach the file input.");
            await dbg.sendCommand("DOM.setFileInputFiles", { files: [p], objectId: result.objectId });
          } finally {
            if (!attached) dbg.detach();
          }
          await settle();
          return `Uploaded ${path.basename(p)} into [${n}]${r.accept ? ` (accepts ${r.accept})` : ""}. ${where()}`;
        },
      },
      {
        name: "read_xml",
        description: "Lines of YukLaGo's current XML that contain a text (a tag such as P96T1, or a value). Use to see what was uploaded before fixing an ED1 error.",
        schema: z.object({ search: z.string().min(1) }),
        run: async ({ search }) => {
          const xml = this.store.getCase(caseId)?.xml ?? "";
          const hits = xml.split("\n").map((l, i) => `${i + 1}: ${l.trim()}`).filter((l) => l.toLowerCase().includes(search.toLowerCase()));
          return hits.slice(0, 60).join("\n") || `No line contains "${search}".`;
        },
      },
      {
        name: "regenerate_xml",
        description: "After changing the case, rebuild the XML file so it can be uploaded again. Returns YukLaGo's own check.",
        schema: z.object({}),
        run: async () => {
          const c = this.store.getCase(caseId);
          if (!c) throw new Error("Case not found");
          await this.engine.recompute(c, this.store.getSettings());
          this.store.saveCase(c);
          const f = this.writeXml(c);
          return `Rebuilt ${path.basename(f)}. YukLaGo check: ${c.xml_check?.missing.length ?? 0} required fields empty${c.xml_check?.missing.length ? ` (${c.xml_check.missing.slice(0, 12).join(", ")})` : ""}, ${c.xml_check?.too_long.length ?? 0} too long. ${c.issues.filter((i) => i.severity === "error").length} errors in YukLaGo.`;
        },
      },
      {
        name: "read_download",
        description: "Read an XML the declarant saved from ED1 in this window (to compare its format with YukLaGo's).",
        schema: z.object({ name: z.string().optional().describe("File name; the latest if omitted") }),
        run: async ({ name }) => {
          const d = name ? this.state.downloads.find((x) => x.name === name) : this.state.downloads[0];
          if (!d) return "No file has been saved from ED1 yet.";
          const raw = fs.readFileSync(d.path);
          return `${d.name}: ${d.analysis ?? ""}\n\n${raw.toString("utf8").slice(0, 4000)}`;
        },
      },
    ];
    const caseTools = this.engine.caseTools(caseId, settings).filter((t) => t.name !== "explain_box");
    return [...browser, ...filing, ...caseTools];
  }
}

/** Root tag, encoding and date format of an XML saved from ED1, compared with YukLaGo's. */
function analyseXml(file: string, ours: string | null): string {
  try {
    const buf = fs.readFileSync(file);
    const head = buf.subarray(0, 400).toString("latin1");
    const enc = /encoding=["']([^"']+)/i.exec(head)?.[1] ?? (buf[0] === 0xef && buf[1] === 0xbb ? "UTF-8 (BOM)" : "not declared");
    const text = /1251/.test(enc) ? buf.toString("latin1") : buf.toString("utf8");
    const root = /<([A-Za-z_][\w.-]*)[\s>]/.exec(text.replace(/<\?xml[^>]*\?>/, "").replace(/<!--[\s\S]*?-->/g, ""))?.[1] ?? "?";
    const ru = (text.match(/\b\d{2}\.\d{2}\.\d{4}\b/g) ?? []).length;
    const iso = (text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? []).length;
    const ourRoot = ours ? /<(GTDXML|KTDXML)>/.exec(ours)?.[1] : null;
    return `Root <${root}>${ourRoot ? (root === ourRoot ? " (same as YukLaGo)" : ` (YukLaGo uses <${ourRoot}>)`) : ""}, encoding ${enc} (YukLaGo writes UTF-8), dates: ${ru} as DD.MM.YYYY, ${iso} as YYYY-MM-DD.`;
  } catch (e) {
    return `Could not read it: ${e instanceof Error ? e.message : String(e)}`;
  }
}
