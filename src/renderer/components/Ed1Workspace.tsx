// The "ED1 Browser Agent" mode of a case: the live ed1.customs.uz page (a native view the main
// process lays over the canvas below) plus a collapsible agent panel, all in the one YukLaGo window.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileDown,
  KeyRound,
  LogIn,
  Globe,
  Home,
  Loader2,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Upload,
  XCircle,
} from "lucide-react";
import type { Case, PortalLogEntry, PortalState } from "../../shared/types";
import { api, errorText } from "../lib/api";
import { Markdown } from "../lib/markdown";
import { Badge, Button, cx, inputCls, type Tone } from "./ui";

const OUTCOME: Record<string, { label: string; tone: Tone }> = {
  ready_to_sign: { label: "Ready for you to sign", tone: "green" },
  validated_clean: { label: "Checked, no errors", tone: "green" },
  needs_declarant: { label: "Needs you", tone: "amber" },
  blocked: { label: "Could not finish", tone: "red" },
  info: { label: "Report", tone: "blue" },
};

const PANEL_W = 340;

export function Ed1Workspace({ c }: { c: Case }) {
  const [st, setSt] = useState<PortalState | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(() => localStorage.getItem("ylg.ed1panel") !== "0");
  const canvas = useRef<HTMLDivElement>(null);

  // Attach the live view and follow its state.
  useEffect(() => {
    let alive = true;
    api()
      .portalOpen(c.id)
      .then((s) => alive && setSt(s))
      .catch((e) => setErr(errorText(e)));
    const off = api().onPortalEvent((e) => {
      if (e.type === "state") setSt({ ...e.state });
      else setSt((s) => (s ? { ...s, log: [...s.log, e.entry].slice(-400) } : s));
    });
    return () => {
      alive = false;
      if (typeof off === "function") off();
    };
  }, [c.id]);

  // Keep the native view exactly on the canvas; hide it whenever a dialog or the command bar is open.
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let raf = 0;
    let last = "";
    const send = (r: { x: number; y: number; width: number; height: number } | null) => {
      const key = JSON.stringify(r);
      if (key === last) return;
      last = key;
      api().portalBounds(r);
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const overlay = document.querySelector(".fixed.inset-0");
        const r = el.getBoundingClientRect();
        send(overlay || document.hidden ? null : { x: r.left, y: r.top, width: r.width, height: r.height });
      });
    };
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    ro.observe(document.body);
    const mo = new MutationObserver(sync);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", sync);
      document.removeEventListener("visibilitychange", sync);
      api().portalBounds(null);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("ylg.ed1panel", open ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [open]);

  const working = st?.phase === "working";
  const otherCase = !!(working && st?.caseId && st.caseId !== c.id);

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Toolbar */}
        <div className="flex h-10 shrink-0 items-center gap-1 border-b border-ink-800 bg-ink-900 px-2">
          <Button size="sm" variant="ghost" title="Back" disabled={!st?.canGoBack} onClick={() => api().portalBack()}>
            <ArrowLeft size={14} />
          </Button>
          <Button size="sm" variant="ghost" title="Reload page" onClick={() => api().portalReload()}>
            {st?.loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={13} />}
          </Button>
          <Button size="sm" variant="ghost" title="ED1 home" onClick={() => api().portalHome()}>
            <Home size={13} />
          </Button>
          <div className="mx-1 flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md border border-ink-800 bg-ink-950 px-2.5 text-[12px]" data-no-i18n>
            {st?.url.startsWith("https://") ? <Lock size={12} className="shrink-0 text-emerald-600" /> : <Globe size={12} className="shrink-0 text-ink-400" />}
            <span className="truncate text-ink-200">{st?.url || "https://ed1.customs.uz/"}</span>
          </div>
          {working ? (
            <Badge tone="blue">
              <Lock size={11} /> Signing locked
            </Badge>
          ) : (
            <Badge tone="neutral">You have control</Badge>
          )}
          <Button size="sm" variant="ghost" title={open ? "Collapse panel" : "Show agent panel"} onClick={() => setOpen((v) => !v)}>
            {open ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
          </Button>
        </div>
        {/* The live page is drawn over this box by the main process. */}
        <div ref={canvas} className="relative min-h-0 flex-1 bg-white">
          <div className="absolute inset-0 flex items-center justify-center text-[12.5px] text-ink-400">
            {err ?? (
              <span className="flex items-center gap-2">
                <Loader2 size={14} className="animate-spin" /> Loading ed1.customs.uz…
              </span>
            )}
          </div>
        </div>
      </div>

      {open ? (
        <AgentDrawer c={c} st={st} working={!!working} otherCase={otherCase} err={err} setErr={setErr} />
      ) : (
        <button
          onClick={() => setOpen(true)}
          title="Show agent panel"
          className="flex w-9 shrink-0 flex-col items-center gap-2 border-l border-ink-800 bg-ink-900 pt-3 text-ink-400 hover:text-ink-100"
        >
          <PanelRightOpen size={15} />
          {working && <Loader2 size={13} className="animate-spin text-brand-500" />}
          {working && (
            <span
              role="button"
              title="Stop & take over (Esc)"
              onClick={(e) => {
                e.stopPropagation();
                void api().portalStop();
              }}
              className="mt-1 flex size-6 items-center justify-center rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100"
            >
              <Square size={11} />
            </span>
          )}
          {st?.result && !working && (
            <span className={cx("size-2 rounded-full", st.result.outcome === "blocked" ? "bg-rose-500" : st.result.outcome === "needs_declarant" ? "bg-amber-400" : "bg-emerald-500")} />
          )}
        </button>
      )}
    </div>
  );
}

function AgentDrawer({ c, st, working, otherCase, err, setErr }: { c: Case; st: PortalState | null; working: boolean; otherCase: boolean; err: string | null; setErr: (e: string | null) => void }) {
  const [text, setText] = useState("");
  const logEnd = useRef<HTMLDivElement>(null);
  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: "end" });
  }, [st?.log.length]);

  const run = async (mode: "file" | "status" | "instruct", instruction?: string) => {
    setErr(null);
    try {
      await api().portalRun(c.id, mode, instruction ?? null);
      if (mode === "instruct") setText("");
    } catch (e) {
      setErr(errorText(e));
    }
  };
  const result = st?.caseId === c.id ? st?.result : null;
  const [tech, setTech] = useState(false);
  const [stirOpen, setStirOpen] = useState(false);
  const [stir, setStir] = useState("");
  const filterByStir = () => {
    setStirOpen(false);
    void run("instruct", `Read-only: open the public clearance status list (БЮДларнинг божхона расмийлаштируви жараёнидаги ҳолати) and filter it by STIR ${stir}. Report the statuses found for that company in a short table. Change nothing.`);
  };

  return (
    <div className="flex shrink-0 flex-col border-l border-ink-800 bg-ink-900 text-[13px]" style={{ width: PANEL_W }}>
      <div className="border-b border-ink-800 px-4 py-3">
        <div className="text-[13.5px] font-semibold text-ink-100">ED1 agent</div>
        {!working && (
          <div className="mt-2 flex items-start gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11.5px] text-emerald-900">
            <ShieldCheck size={13} className="mt-px shrink-0" />
            <span>Log in with E-IMZO yourself. The agent never signs or submits; it stops on the signing screen for you.</span>
          </div>
        )}
      </div>

      <div className="space-y-2 border-b border-ink-800 px-4 py-3">
        {otherCase ? (
          <div className="text-[12px] text-ink-400">The agent is working on another case. Stop it first.</div>
        ) : !working ? (
          <>
            <Button variant="primary" className="h-9 w-full" disabled={!c.xml} onClick={() => run("file")} title={c.xml ? "" : "Run the agents on this declaration first"}>
              <Upload size={14} /> Upload, check and fix this declaration
            </Button>
            <Button className="h-9 w-full" onClick={() => run("status")}>
              <Search size={14} /> Check clearance status & balance
            </Button>
            <div className="flex gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && text.trim() && run("instruct", text.trim())}
                placeholder="Or tell the agent, e.g. “set Box 31 marks to N/M”"
                className={cx(inputCls, "h-9")}
              />
              <Button className="h-9" disabled={!text.trim()} onClick={() => run("instruct", text.trim())}>
                <ArrowRight size={14} />
              </Button>
            </div>
          </>
        ) : (
          <Button variant="danger" className="h-9 w-full" onClick={() => api().portalStop()}>
            <Square size={13} /> Stop & take over (Esc)
          </Button>
        )}
        {err && <div className="text-[12px] text-rose-700">{err}</div>}
      </div>

      {result && !working && (
        <div className="max-h-[50%] overflow-auto border-b border-ink-800 px-4 py-3">
          <div className="flex items-start gap-2">
            {result.outcome === "blocked" ? (
              <XCircle size={15} className="mt-0.5 shrink-0 text-rose-600" />
            ) : result.outcome === "needs_declarant" ? (
              <KeyRound size={15} className="mt-0.5 shrink-0 text-amber-600" />
            ) : (
              <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-ink-100" data-no-i18n>
                  {result.headline || OUTCOME[result.outcome]?.label}
                </span>
                <Badge tone={OUTCOME[result.outcome]?.tone ?? "neutral"}>{OUTCOME[result.outcome]?.label ?? result.outcome}</Badge>
              </div>
              <div className="mt-1 text-[12.5px] leading-snug text-ink-300" data-no-i18n>
                <Markdown text={result.summary} />
              </div>
            </div>
          </div>
          {result.remaining_errors.length > 0 && (
            <div className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-2 py-1.5 text-[12px] text-rose-900" data-no-i18n>
              {result.remaining_errors.map((e, i) => (
                <div key={i}>• {e}</div>
              ))}
            </div>
          )}
          {result.needs_login ? (
            <div className="mt-2.5 space-y-2">
              <div className="flex gap-2">
                <Button size="sm" variant="primary" className="flex-1" onClick={() => run(result.mode && result.mode !== "instruct" ? result.mode : "status")}>
                  <LogIn size={13} /> Logged in? Continue
                </Button>
                {(result.mode ?? "status") === "status" && (
                  <Button size="sm" className="flex-1" onClick={() => setStirOpen((v) => !v)}>
                    <Search size={13} /> Filter by STIR
                  </Button>
                )}
              </div>
              {stirOpen && (
                <div className="flex gap-2">
                  <input
                    autoFocus
                    value={stir}
                    onChange={(e) => setStir(e.target.value.replace(/\D/g, "").slice(0, 9))}
                    onKeyDown={(e) => e.key === "Enter" && stir.length === 9 && filterByStir()}
                    placeholder="Company STIR, 9 digits"
                    className={cx(inputCls, "h-8 font-mono")}
                  />
                  <Button size="sm" className="h-8" disabled={stir.length !== 9} onClick={filterByStir}>
                    <ArrowRight size={13} />
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-2 text-[12px] font-medium text-ink-100">
              <span>Next:</span> <span data-no-i18n>{result.next_step_for_declarant}</span>
            </div>
          )}
          {(result.details || result.edits_made.length > 0) && (
            <details className="mt-2 text-[12px] text-ink-400">
              <summary className="cursor-pointer select-none hover:text-ink-200">Details</summary>
              <div className="mt-1 space-y-1" data-no-i18n>
                {result.details && <div>{result.details}</div>}
                {result.edits_made.map((e, i) => (
                  <div key={i}>• {e}</div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {st && st.downloads.length > 0 && (
        <div className="border-b border-ink-800 px-4 py-2">
          <div className="mb-1 text-[11px] font-semibold tracking-wide text-ink-400 uppercase">Saved from ED1</div>
          {st.downloads.slice(0, 4).map((d) => (
            <button key={d.path} className="block w-full cursor-pointer rounded px-1 py-1 text-left hover:bg-ink-750" onClick={() => api().portalShowFile(d.path)} data-no-i18n>
              <div className="flex items-center gap-1.5 truncate text-[12px] text-ink-100">
                <FileDown size={12} /> {d.name}
              </div>
              {d.analysis && <div className="text-[11px] text-ink-400">{d.analysis}</div>}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center px-4 pt-2">
        <span className="text-[11px] font-semibold tracking-wide text-ink-400 uppercase">Agent timeline</span>
        <button className="ml-auto text-[11px] text-ink-400 hover:text-ink-100" onClick={() => setTech((v) => !v)}>
          {tech ? "Hide technical log" : "Technical log"}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-4 py-2 text-[12px] leading-[1.6]">
        {(st?.log ?? [])
          .filter((l) => tech || !l.tech)
          .map((l, i) => (
            <LogLine key={i} l={l} />
          ))}
        <div ref={logEnd} />
      </div>
    </div>
  );
}

function LogLine({ l }: { l: PortalLogEntry }) {
  const color = { info: "text-ink-300", tool: "text-ink-200", result: "text-emerald-700", warn: "text-amber-700", guard: "text-rose-700 font-semibold" }[l.kind];
  return (
    <div className={cx("flex gap-2 break-words", color, l.tech && "font-mono text-[11px] text-ink-500")}>
      <span className="shrink-0 font-mono text-[10.5px] leading-[1.9] text-ink-500 tnum">{new Date(l.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
      <span className="min-w-0">
        {l.kind === "guard" ? "🔒 " : ""}
        {l.text}
      </span>
    </div>
  );
}
