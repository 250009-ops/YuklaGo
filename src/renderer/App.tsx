import { useCallback, useEffect, useMemo, useState } from "react";
import { FileJson, FilePenLine, FileText, Play, RotateCw, Square, Trash2, FileCode2, Sparkles, BadgeCheck, Undo2 } from "lucide-react";
import type { AgentEvent, Case, Client, Settings } from "../shared/types";
import { api, errorText } from "./lib/api";
import { STATUS } from "./lib/model";
import { AuditPage } from "./components/AuditPage";
import { CaseSetup } from "./components/CaseSetup";
import { CasesPage } from "./components/CasesPage";
import { ClientsDialog } from "./components/ClientsDialog";
import { CommandBar } from "./components/CommandBar";
import { SettingsPage } from "./components/SettingsPage";
import { NavRail, OverflowMenu, PageHeader, type Page } from "./components/Shell";
import { TariffPage, useTariffInfo } from "./components/TariffImport";
import { Workbench } from "./components/Workbench";
import { Badge, Button, RegimeBadge } from "./components/ui";

export function App() {
  const [cases, setCases] = useState<Case[]>([]);
  const [page, setPage] = useState<Page>({ name: "cases" });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ text: string; tone: "error" | "ok" } | null>(null);
  const [clientsOpen, setClientsOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [jump, setJump] = useState<{ target: string; nonce: number } | null>(null);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("ylg.nav") === "1";
    } catch {
      return false;
    }
  });
  const [caseCollapsed, setCaseCollapsed] = useState(true); // the workbench needs the width; rail starts collapsed there
  const [tariffTick, setTariffTick] = useState(0);
  const { info: tariff } = useTariffInfo(tariffTick);

  const currentId = page.name === "case" ? page.id : null;
  const current = useMemo(() => cases.find((c) => c.id === currentId) ?? null, [cases, currentId]);

  const notify = useCallback((text: string, tone: "error" | "ok" = "error") => {
    setToast({ text, tone });
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 5000);
  }, []);

  const upsert = useCallback((c: Case) => {
    setCases((list) => {
      const i = list.findIndex((x) => x.id === c.id);
      if (i < 0) return [c, ...list];
      const next = [...list];
      next[i] = c;
      return next;
    });
  }, []);

  useEffect(() => {
    (async () => {
      const [cs, st, cl] = await Promise.all([api().listCases(), api().getSettings(), api().listClients()]);
      setCases(cs);
      setSettings(st);
      setClients(cl);
    })();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("ylg.nav", collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  useEffect(
    () =>
      api().onEvent((e: AgentEvent) => {
        if (e.type === "case-updated") {
          upsert(e.case);
          return;
        }
        if (e.type === "chat-state") {
          setBusy((b) => ({ ...b, [e.caseId]: e.active }));
          return;
        }
        if (e.type === "run-started") setBusy((b) => ({ ...b, [e.caseId]: true }));
        if (e.type === "run-finished") setBusy((b) => ({ ...b, [e.caseId]: false }));
        setCases((list) =>
          list.map((c) => {
            if (c.id !== e.caseId) return c;
            switch (e.type) {
              case "run-started":
                return c.runs.some((r) => r.id === e.run.id) ? c : { ...c, runs: [...c.runs, e.run] };
              case "step-update":
                return { ...c, runs: c.runs.map((r) => (r.id !== e.runId ? r : { ...r, steps: r.steps.map((s) => (s.id === e.step.id ? { ...e.step } : s)) })) };
              case "thinking-delta":
                return { ...c, runs: c.runs.map((r) => (r.id !== e.runId ? r : { ...r, steps: r.steps.map((s) => (s.id === e.stepId ? { ...s, thinking: s.thinking + e.text } : s)) })) };
              case "assistant-delta":
                return { ...c, messages: c.messages.map((m) => (m.id === e.messageId ? { ...m, text: m.text + e.text } : m)) };
              case "run-finished":
                return { ...c, runs: c.runs.map((r) => (r.id === e.runId ? { ...r, status: e.status } : r)) };
              default:
                return c;
            }
          }),
        );
      }),
    [upsert],
  );

  const guard = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
      try {
        return await fn();
      } catch (e) {
        notify(errorText(e));
        return undefined;
      }
    },
    [notify],
  );

  const openCase = (id: string) => setPage(id ? { name: "case", id } : { name: "cases" });
  const newCase = async () => {
    const c = await guard(() => api().createCase({}));
    if (c) {
      upsert(c);
      openCase(c.id);
    }
  };
  const withCase = (c: Case | null) => c;

  const caseActions = (c: Case) => ({
    attachPaths: async (paths: string[]) => {
      if (!paths.length) return;
      const u = await guard(() => api().attachFiles(c.id, paths));
      if (u) upsert(u);
    },
    attachData: async (files: File[]) => {
      if (!files.length) return;
      const payload = await Promise.all(files.map(async (f) => ({ name: f.name, data: await f.arrayBuffer() })));
      const u = await guard(() => api().attachFileData(c.id, payload));
      if (u) upsert(u);
    },
    pick: async () => {
      const paths = await api().pickFiles();
      if (paths.length) {
        const u = await guard(() => api().attachFiles(c.id, paths));
        if (u) upsert(u);
      }
    },
    removeFile: async (fileId: string) => {
      const u = await guard(() => api().removeFile(c.id, fileId));
      if (u) upsert(u);
    },
    samples: async () => {
      const u = await guard(() => api().loadSamples(c.id));
      if (u) upsert(u);
    },
    run: async () => {
      setBusy((b) => ({ ...b, [c.id]: true }));
      const ok = await guard(() => api().runPipeline(c.id).then(() => true));
      if (!ok) setBusy((b) => ({ ...b, [c.id]: false }));
    },
    send: async (text: string) => {
      setBusy((b) => ({ ...b, [c.id]: true }));
      const ok = await guard(() => api().sendMessage(c.id, text).then(() => true));
      if (!ok) setBusy((b) => ({ ...b, [c.id]: false }));
    },
    cancel: async () => {
      await api().cancel(c.id);
    },
    update: async (patch: Parameters<ReturnType<typeof api>["updateCase"]>[1]) => {
      const u = await guard(() => api().updateCase(c.id, patch));
      if (u) upsert(u);
    },
    recalc: async () => {
      const u = await guard(() => api().recalculate(c.id));
      if (u) upsert(u);
    },
    exportFile: async (kind: "xml" | "json" | "pdf") => {
      const p = await guard(() => api().exportFile(c.id, kind));
      if (p) notify(`Saved ${p}`, "ok");
    },
    correction: async () => {
      const k = await guard(() => api().createCorrection(c.id));
      if (k) {
        upsert(k);
        openCase(k.id);
      }
    },
    remove: async () => {
      await guard(() => api().deleteCase(c.id));
      setCases((l) => l.filter((x) => x.id !== c.id));
      setPage({ name: "cases" });
    },
    notify,
  });

  const isBusy = (c: Case | null) => (c ? !!busy[c.id] || c.runs.some((r) => r.status === "running") : false);
  const tariffCount = tariff?.count ?? null;

  let body: React.ReactNode = null;
  if (page.name === "cases") {
    body = (
      <CasesPage
        cases={cases}
        clients={clients}
        settings={settings}
        tariffCount={tariffCount}
        onOpen={openCase}
        onNew={newCase}
        onCorrection={(id) => {
          const c = cases.find((x) => x.id === id);
          if (c) caseActions(c).correction();
        }}
        onExport={(id) => {
          const c = cases.find((x) => x.id === id);
          if (c) caseActions(c).exportFile("xml");
        }}
        onImportTariff={() => setPage({ name: "tariff" })}
      />
    );
  } else if (page.name === "case") {
    const c = withCase(current);
    if (!c) body = <div className="flex flex-1 items-center justify-center text-ink-400">Case not found.</div>;
    else {
      const a = caseActions(c);
      const b = isBusy(c);
      const setup = !c.shipment && !b && c.runs.length === 0 && c.regime !== "KTD";
      const st = b ? { label: "Agents working", tone: "blue" as const } : c.regime === "KTD" && c.status !== "ready" ? { label: "KTD active", tone: "amber" as const } : STATUS[c.status];
      body = (
        <div className="flex min-w-0 flex-1 flex-col">
          <PageHeader
            crumbs={[
              <button key="c" className="hover:text-ink-100" onClick={() => setPage({ name: "cases" })}>
                Cases
              </button>,
              <span key="t" className="flex min-w-0 items-center gap-2">
                <RegimeBadge regime={c.regime} base={c.base_regime} />
                <input
                  key={c.id + c.title}
                  defaultValue={c.title}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== c.title && a.update({ title: e.target.value.trim() })}
                  onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                  className="min-w-0 rounded bg-transparent px-1 font-medium outline-none hover:bg-ink-750 focus:bg-ink-750"
                  style={{ width: `${Math.min(48, Math.max(10, c.title.length + 2))}ch` }}
                />
              </span>,
            ]}
            status={
              <>
                <Badge tone={st.tone}>{st.label}</Badge>
                {c.filed_at && !b && <Badge tone="green">Filed</Badge>}
                {c.demo && <Badge tone="violet">Demo data</Badge>}
              </>
            }
          >
            {!setup && c.regime !== "KTD" && (
              <select
                value={c.client_id ?? ""}
                onChange={(e) => a.update({ client_id: e.target.value || null })}
                className="h-8 max-w-48 rounded-md border border-ink-800 bg-ink-900 px-2 text-[12.5px] text-ink-200 outline-none"
                title={c.base_regime === "EX10" ? "Client (exporter)" : "Client (importer)"}
              >
                <option value="">Client: from documents</option>
                {clients.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            )}
            {b ? (
              <Button onClick={a.cancel}>
                <Square size={12} /> Stop agents
              </Button>
            ) : c.declaration ? null : c.regime !== "KTD" && !setup ? (
              <Button variant="primary" disabled={!c.files.length} onClick={a.run}>
                <Play size={13} /> Run agents
              </Button>
            ) : null}
            <OverflowMenu
              items={[
                ...(c.declaration
                  ? [
                      { label: "Export XML", icon: <FileCode2 size={14} />, onClick: () => a.exportFile("xml"), disabled: !c.xml },
                      { label: "Export PDF draft", icon: <FileText size={14} />, onClick: () => a.exportFile("pdf") },
                      { label: "Export JSON", icon: <FileJson size={14} />, onClick: () => a.exportFile("json") },
                    ]
                  : []),
                ...(c.regime !== "KTD" && c.files.length ? [{ label: c.shipment ? "Re-run agents" : "Extract & build draft", icon: c.shipment ? <RotateCw size={14} /> : <Sparkles size={14} />, onClick: a.run, disabled: b }] : []),
                ...(c.declaration
                  ? [
                      c.filed_at
                        ? { label: "Mark as not filed", icon: <Undo2 size={14} />, onClick: () => a.update({ filed_at: null }) }
                        : { label: "Mark as filed on ED1", icon: <BadgeCheck size={14} />, onClick: () => a.update({ filed_at: new Date().toISOString() }), disabled: b },
                    ]
                  : []),
                ...(c.regime !== "KTD" && c.declaration && c.filed_at ? [{ label: "Start KTD correction", icon: <FilePenLine size={14} />, onClick: a.correction, disabled: b }] : []),
                { label: "Delete case", icon: <Trash2 size={14} />, onClick: a.remove, danger: true, confirm: "Click again to delete" },
              ]}
            />
          </PageHeader>
          {setup ? (
            <CaseSetup
              c={c}
              clients={clients}
              settings={settings}
              busy={b}
              onUpdate={a.update}
              onPick={a.pick}
              onDrop={a.attachData}
              onRemove={a.removeFile}
              onSamples={a.samples}
              onRun={a.run}
              onCancel={() => setPage({ name: "cases" })}
              onOpenSettings={() => setPage({ name: "settings", section: "ai" })}
            />
          ) : (
            <Workbench key={c.id} c={c} busy={b} actions={a} jump={jump} onOpenSettings={(section) => setPage({ name: "settings", section })} />
          )}
        </div>
      );
    }
  } else if (page.name === "tariff") {
    body = <TariffPage initialQ={page.q} onChanged={() => setTariffTick((x) => x + 1)} />;
  } else if (page.name === "audit") {
    body = <AuditPage cases={cases} onOpen={openCase} />;
  } else if (page.name === "settings" && settings) {
    body = (
      <SettingsPage
        key={JSON.stringify(settings).length}
        settings={settings}
        section={page.section ?? "base"}
        go={(section) => setPage({ name: "settings", section })}
        onSaved={(s) => {
          setSettings(s);
          notify("Settings saved", "ok");
        }}
        onTariffChanged={() => setTariffTick((x) => x + 1)}
      />
    );
  }

  return (
    <div className="flex h-full overflow-hidden bg-ink-950">
      <NavRail
        page={page}
        go={setPage}
        collapsed={page.name === "case" ? caseCollapsed : collapsed}
        setCollapsed={page.name === "case" ? setCaseCollapsed : setCollapsed}
        settings={settings}
        clients={clients.length}
        onClients={() => setClientsOpen(true)}
        onCommand={() => setCmdOpen(true)}
        counts={{ cases: cases.length, tariff: tariffCount ?? 1 }}
      />
      <main className="flex min-w-0 flex-1">{body}</main>
      <CommandBar
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        cases={cases}
        current={page.name === "case" ? current : null}
        actions={{
          openCase,
          newCase,
          jump: (target) => setJump({ target, nonce: Date.now() }),
          correction: () => current && caseActions(current).correction(),
          exportFile: (k) => current && caseActions(current).exportFile(k),
          tariff: (q) => setPage({ name: "tariff", q }),
          settings: (section) => setPage({ name: "settings", section }),
        }}
      />
      {clientsOpen && <ClientsDialog clients={clients} onClose={() => setClientsOpen(false)} onChange={setClients} />}
      {toast && (
        <div
          role="status"
          className={`fade-up fixed right-5 bottom-14 z-50 max-w-md rounded-lg border px-3.5 py-2.5 text-[12.5px] shadow-lg shadow-slate-900/10 ${
            toast.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
          onClick={() => setToast(null)}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
