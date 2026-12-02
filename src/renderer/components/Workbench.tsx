import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Globe,
  AlertTriangle,
  Bot,
  Check,
  CheckCheck,
  CheckCircle2,
  Circle,
  CircleHelp,
  Copy,
  FilePenLine,
  FileCode2,
  FileText,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Save,
  XCircle,
} from "lucide-react";
import type { Case, CaseOverrides, PaymentMethod } from "../../shared/types";
import { api, fmt } from "../lib/api";
import { TRANSACTION_NATURE } from "../../main/knowledge/reference";
import { BOX_LABELS, SECTIONS, allLines, counts, customsValue, headerProv, isCriticalKey, itemProv, sourceLabel, type FieldInfo } from "../lib/model";
import { ReviewCard, type ReviewNav } from "./ReviewCard";
import { AgentPanel } from "./AgentPanel";
import { Ed1Workspace } from "./Ed1Workspace";
import { KtdChanges } from "./KtdChanges";
import { SourceViewer, type SourceFocus } from "./SourceViewer";
import { Badge, BoxTag, Button, CommitInput, Empty, PROV, ProvBadge, SectionHead, ToggleRow, cx, inputCls, type Provenance } from "./ui";

export const METHODS: Record<PaymentMethod, string> = {
  "БН": "Cashless bank transfer",
  "КТ": "Cash payment",
  "УН": "Conditional assessment",
  "ОО": "Exempt / not payable",
  "ОП": "Deferred / installment",
  "РП": "Installments (legacy)",
};

// Header box grid spans (of 12) so paired fields line up.
const SPAN: Record<string, number> = { "1": 3, "3": 3, "5": 3, "6": 3, "7": 6, "2": 6, "8": 6, "9": 6, "14": 6, "54": 6, "11": 4, "15": 4, "17": 4, "18": 6, "21": 6, "25": 3, "26": 3, "20": 6, "22": 4, "23": 4, "24": 4, "12": 4, "29": 4, "30": 4 };
const LONG = new Set(["2", "8", "9", "14", "54", "30"]);

interface Actions {
  update: (patch: { overrides?: CaseOverrides }) => Promise<void>;
  recalc: () => Promise<void>;
  exportFile: (k: "xml" | "json" | "pdf") => Promise<void>;
  correction: () => Promise<void>;
  send: (t: string) => Promise<void>;
  run: () => Promise<void>;
  cancel: () => Promise<void>;
  pick: () => Promise<void>;
  removeFile: (id: string) => Promise<void>;
  notify: (t: string, tone?: "ok" | "error") => void;
}

export type CaseMode = "draft" | "xml" | "ed1" | "ktd";
const SEC_MODE: Record<string, CaseMode> = { changes: "ktd", issues: "xml", xml: "xml" };
const secMode = (id: string): CaseMode => SEC_MODE[id] ?? "draft";

export function Workbench({ c, busy, actions, jump, onOpenSettings }: { c: Case; busy: boolean; actions: Actions; jump: { target: string; nonce: number } | null; onOpenSettings?: (section: string) => void }) {
  const [rightTab, setRightTab] = useState<"source" | "agents">(c.shipment && !busy ? "source" : "agents");
  const [rightOpen, setRightOpen] = useState(true);
  const [rightW, setRightW] = useState(() => Math.round(Math.min(540, Math.max(360, window.innerWidth * 0.3))));
  const [focus, setFocus] = useState<SourceFocus | null>(null);
  const [active, setActive] = useState("parties");
  const [mode, setMode] = useState<CaseMode>(c.regime === "KTD" ? "ktd" : "draft");
  const shows = (id: string) => secMode(id) === mode;
  const centerRef = useRef<HTMLDivElement>(null);
  const k = useMemo(() => counts(c), [c]);
  const o = c.overrides;
  const setO = useCallback((patch: Partial<CaseOverrides>) => actions.update({ overrides: { ...c.overrides, ...patch } }), [actions, c.overrides]);
  const confirm = (keys: string[]) => setO({ confirmed: { ...(o.confirmed ?? {}), ...Object.fromEntries(keys.map((x) => [x, true])) } });

  useEffect(() => {
    if (busy) setRightTab("agents");
  }, [busy]);

  const scrollTo = (id: string, flash = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: id.startsWith("sec-") ? "start" : "center", behavior: "smooth" });
    if (flash) {
      el.classList.remove("flash");
      void el.offsetWidth;
      el.classList.add("flash");
      (el.querySelector("input,select") as HTMLElement | null)?.focus({ preventScroll: true });
    }
  };
  useEffect(() => {
    if (!jump) return;
    const t = jump.target;
    setMode(t.startsWith("sec-") ? secMode(t.slice(4)) : "draft");
    window.setTimeout(() => scrollTo(t, !t.startsWith("sec-")), 60);
  }, [jump?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = (target: string) => {
    setMode(target.startsWith("sec-") ? secMode(target.slice(4)) : "draft");
    window.setTimeout(() => scrollTo(target, !target.startsWith("sec-")), 80);
  };

  const reviewNav: ReviewNav = {
    goBox: (box) => goTo(`f-b${box}`),
    goSection: (sec) => goTo(`sec-${sec}`),
    openSettings: (section) => onOpenSettings?.(section),
    addDoc: actions.pick,
  };

  const nextUnverified = () => {
    const list = k.fields.filter((f) => f.prov === "error" || f.prov === "ai");
    if (!list.length) return actions.notify("Nothing left to verify.", "ok");
    if (mode !== "draft") {
      setMode("draft");
      window.setTimeout(nextUnverified, 80);
      return;
    }
    const el = centerRef.current;
    const top = el?.scrollTop ?? 0;
    const pick =
      list.find((f) => {
        const n = document.getElementById(`f-${f.key}`);
        return n && el && n.getBoundingClientRect().top - el.getBoundingClientRect().top > 80 && n.offsetTop > top;
      }) ?? list[0];
    scrollTo(`f-${pick.key}`, true);
  };

  // Track which section is in view for the navigator.
  const onScroll = () => {
    const el = centerRef.current;
    if (!el) return;
    const secs = Array.from(el.querySelectorAll<HTMLElement>("[data-sec]"));
    const y = el.getBoundingClientRect().top + 60;
    let cur = secs[0]?.dataset.sec ?? "parties";
    for (const s of secs) if (s.getBoundingClientRect().top <= y) cur = s.dataset.sec!;
    setActive(cur);
  };

  const show = (box: string, value: string) => {
    setRightOpen(true);
    setRightTab("source");
    setFocus({ box, value, nonce: Date.now() });
  };

  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = rightW;
    const move = (ev: MouseEvent) => setRightW(Math.min(Math.max(320, w0 - (ev.clientX - x0)), Math.round(window.innerWidth * 0.45)));
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      document.body.style.cursor = "";
    };
    document.body.style.cursor = "col-resize";
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const d = c.declaration;
  const cv = customsValue(c);
  const isKtd = c.regime === "KTD";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ModeBar c={c} mode={mode} setMode={setMode} />
      {mode === "ed1" ? (
        <Ed1Workspace c={c} />
      ) : (
      <div className="flex min-h-0 flex-1">
        {/* Left: section navigator */}
        {mode !== "ktd" && <Navigator c={c} fields={k.fields} active={active} shows={shows} go={(id) => scrollTo(`sec-${id}`)} goItem={(n) => scrollTo(`item-${n}`)} />}

        {/* Center: GTD form */}
        <div ref={centerRef} onScroll={onScroll} className="min-w-0 flex-1 overflow-y-auto bg-ink-950">
          <div className="mx-auto max-w-[1080px] px-6 pt-4 pb-10">
            {!d ? (
              <Waiting c={c} busy={busy} onRun={actions.run} />
            ) : (
              <>
                {mode === "draft" && !busy && (!rightOpen || rightTab === "source") && (
                  <div className="mb-5">
                    <ReviewCard c={c} nav={reviewNav} />
                  </div>
                )}
                {isKtd && shows("changes") && (
                  <Sec id="changes" title="Changes (KTD)">
                    <KtdChanges c={c} setO={setO} />
                  </Sec>
                )}
                {SECTIONS.filter((s) => shows(s.id)).map((s) => {
                  const boxes = s.boxes.filter((n) => n in d.boxes);
                  const aiKeys = boxes.filter((n) => headerProv(c, n).prov === "ai" && !isCriticalKey(`b${n}`)).map((n) => `b${n}`);
                  return (
                    <Sec
                      key={s.id}
                      id={s.id}
                      title={s.label}
                      right={
                        aiKeys.length > 0 && (
                          <Button size="sm" variant="ghost" onClick={() => confirm(aiKeys)} title="Mark the minor AI-filled boxes in this section as checked. Money and legal boxes must be confirmed one by one.">
                            <CheckCheck size={13} /> Confirm {aiKeys.length} minor fields
                          </Button>
                        )
                      }
                    >
                      <div className="grid grid-cols-12 gap-x-3 gap-y-3 rounded-lg border border-ink-800 bg-ink-900 p-4">
                        {boxes.map((n) => {
                          const pv = headerProv(c, n);
                          const overridden = o.box_values?.[n] != null;
                          return (
                            <BoxField
                              key={n}
                              id={`f-b${n}`}
                              box={n}
                              label={BOX_LABELS[n] ?? `Box ${n}`}
                              span={SPAN[n] ?? 4}
                              prov={pv.prov}
                              message={pv.message}
                              onConfirm={() => confirm([`b${n}`])}
                              onFocus={() => show(n, d.boxes[n])}
                              extra={
                                overridden && (
                                  <button className="text-[11px] text-ink-400 hover:text-ink-100" onClick={() => setO({ box_values: Object.fromEntries(Object.entries(o.box_values ?? {}).filter(([b]) => b !== n)) })}>
                                    reset
                                  </button>
                                )
                              }
                            >
                              <CommitInput
                                value={d.boxes[n]}
                                disabled={busy || ["1", "5", "12", "22", "23"].includes(n)}
                                className={cx(LONG.has(n) && "text-[12.5px]")}
                                placeholder="empty"
                                onCommit={(v) => setO({ box_values: { ...(o.box_values ?? {}), [n]: v ?? "" } })}
                              />
                            </BoxField>
                          );
                        })}
                      </div>
                    </Sec>
                  );
                })}
                {mode === "draft" && (
                <>
                <Sec id="items" title={`Commodity items (${d.items.length})`}>
                  <div className="space-y-3">
                    {d.items.map((it) => (
                      <ItemCard key={it.box32_item_no} c={c} n={it.box32_item_no} busy={busy} setO={setO} confirm={confirm} show={show} />
                    ))}
                  </div>
                </Sec>
                <Sec id="payments" title="Payments & totals (Box 47, B)" right={<Button size="sm" variant="ghost" disabled={busy} onClick={actions.recalc}><RefreshCw size={12} /> Recalculate</Button>}>
                  <Payments c={c} setO={setO} busy={busy} />
                </Sec>
                <Sec id="docs" title="Attached documents (Box 44)">
                  <Docs c={c} onRemove={actions.removeFile} show={(name) => show("44", name)} />
                </Sec>
                </>
                )}
                {mode === "xml" && (
                <>
                <Sec id="issues" title={`Validation (${c.issues.length})`}>
                  <Issues c={c} />
                </Sec>
                <Sec id="xml" title="Export file">
                  <XmlView c={c} setO={setO} />
                </Sec>
                </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: source documents / agents */}
        {rightOpen && (
          <div className="relative flex shrink-0 flex-col border-l border-ink-800 bg-ink-900" style={{ width: rightW }}>
            <div onMouseDown={startDrag} className="absolute top-0 bottom-0 -left-1 z-20 w-2 cursor-col-resize hover:bg-brand-500/20" title="Drag to resize" />
            <div className="flex h-10 shrink-0 items-center gap-1 border-b border-ink-800 px-2">
              <PaneTab on={rightTab === "source"} onClick={() => setRightTab("source")} icon={<FileText size={13} />} label="Source documents" badge={c.files.length} />
              <PaneTab
                on={rightTab === "agents"}
                onClick={() => setRightTab("agents")}
                icon={busy ? <Loader2 size={13} className="animate-spin text-brand-400" /> : <Bot size={13} />}
                label="Agents"
              />
              {rightTab === "source" && (
                <button
                  className="ml-auto flex size-7 items-center justify-center rounded-md text-ink-400 hover:bg-ink-750"
                  onClick={() => setRightW((w) => (w >= Math.round(window.innerWidth * 0.44) ? Math.round(Math.min(540, Math.max(360, window.innerWidth * 0.3))) : Math.round(window.innerWidth * 0.45)))}
                  title={rightW >= Math.round(window.innerWidth * 0.44) ? "Narrow the document view" : "Widen to read scans (45%)"}
                >
                  {rightW >= Math.round(window.innerWidth * 0.44) ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
              )}
              <button className={cx("flex size-7 items-center justify-center rounded-md text-ink-400 hover:bg-ink-750", rightTab !== "source" && "ml-auto")} onClick={() => setRightOpen(false)} title="Hide panel">
                <PanelRightClose size={15} />
              </button>
            </div>
            {rightTab === "source" ? (
              <SourceViewer c={c} focus={focus} />
            ) : (
              <AgentPanel
                c={c}
                busy={busy}
                onSend={actions.send}
                onRun={actions.run}
                onCancel={actions.cancel}
                onPick={actions.pick}
                nav={reviewNav}
              />
            )}
          </div>
        )}
      </div>
      )}

      {/* Bottom: sticky workbench bar (hidden on the ED1 tab to give the portal the height) */}
      {mode !== "ed1" && (
      <div className="flex h-11 shrink-0 items-center gap-4 border-t border-ink-800 bg-ink-900 px-4 text-[12.5px]">
        <button onClick={nextUnverified} className="flex items-center gap-3 rounded-md px-2 py-1 hover:bg-ink-750" title="Jump to the next field that needs checking">
          <span className={cx("flex items-center gap-1.5 tnum", k.errors ? "text-rose-700" : "text-ink-400")}>
            <span className={cx("size-1.5 rounded-full", k.errors ? "bg-rose-500" : "bg-ink-600")} />
            {k.errors} errors
          </span>
          <span className={cx("flex items-center gap-1.5 tnum", k.critical ? "font-medium text-amber-700" : "text-ink-400")} title="HS codes, values, rates and payments filled by AI">
            <span className="size-1.5 rounded-full bg-amber-500" />
            {k.critical} critical to verify
          </span>
          <span className="flex items-center gap-1.5 text-ink-400 tnum" title="Names, addresses, weights and other minor AI-filled fields">
            <span className="size-1.5 rounded-full bg-amber-200" />
            {k.minor} minor
          </span>
          <span className="flex items-center gap-1.5 text-emerald-700 tnum">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            {k.verified} verified
          </span>
        </button>
        <div className="mx-auto flex items-center gap-5 font-mono text-[12px] tnum">
          <span className="text-ink-400">
            Customs value <span className="text-ink-100">{fmt(cv, 0)}</span> UZS
          </span>
          <span className="text-ink-400">
            Total payable <span className="font-semibold text-ink-100">{fmt(c.payments?.grand_total_uzs ?? null, 0)}</span> UZS
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!rightOpen && (
            <Button size="sm" variant="ghost" onClick={() => setRightOpen(true)}>
              <PanelRightOpen size={13} /> Panel
            </Button>
          )}
          <Button
            size="sm"
            disabled={busy || !c.shipment}
            onClick={async () => {
              await actions.recalc();
              actions.notify("Draft saved and recalculated", "ok");
            }}
          >
            <Save size={13} /> Save draft
          </Button>
          {mode === "draft" ? (
            <Button size="sm" variant="primary" disabled={!c.xml || busy} title="Open ed1.customs.uz with the ED1 agent" onClick={() => setMode("ed1")}>
              <Globe size={13} /> File on ED1
            </Button>
          ) : (
            <Button size="sm" variant="primary" disabled={!c.xml || busy} onClick={() => actions.exportFile("xml")}>
              <FileCode2 size={13} /> Export XML
            </Button>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
function ModeBar({ c, mode, setMode }: { c: Case; mode: CaseMode; setMode: (m: CaseMode) => void }) {
  const errs = c.issues.filter((i) => i.severity === "error").length;
  const tabs: { id: CaseMode; label: string; icon: ReactNode; badge?: ReactNode; off?: boolean }[] = [
    { id: "draft", label: "Draft & Docs", icon: <FileText size={13} /> },
    { id: "xml", label: "Checks & Export", icon: <FileCode2 size={13} />, badge: errs ? <Count tone="red" n={errs} /> : undefined },
    { id: "ed1", label: "ED1 Browser Agent", icon: <Globe size={13} /> },
    ...(c.regime === "KTD" ? [{ id: "ktd" as CaseMode, label: "Changes (KTD)", icon: <FilePenLine size={13} />, badge: c.diff.length ? <span className="font-mono text-[11px] text-ink-400">{c.diff.length}</span> : undefined }] : []),
  ];
  return (
    <div className="flex h-9 shrink-0 items-end gap-1 border-b border-ink-800 bg-ink-900 px-3">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => setMode(t.id)}
          className={cx(
            "relative flex h-8 items-center gap-1.5 px-3 text-[12.5px] whitespace-nowrap",
            mode === t.id ? "font-medium text-ink-100" : "text-ink-400 hover:text-ink-200",
          )}
        >
          {t.icon}
          {t.label}
          {t.badge}
          {mode === t.id && <span className="absolute right-2 bottom-0 left-2 h-0.5 rounded-full bg-brand-500" />}
        </button>
      ))}
    </div>
  );
}

function Sec({ id, title, right, children }: { id: string; title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section data-sec={id} id={`sec-${id}`} className="mb-6 scroll-mt-2">
      <SectionHead title={title} right={right} />
      {children}
    </section>
  );
}

function PaneTab({ on, onClick, icon, label, badge }: { on: boolean; onClick: () => void; icon: ReactNode; label: string; badge?: number }) {
  return (
    <button onClick={onClick} className={cx("flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12.5px]", on ? "bg-ink-750 font-medium text-ink-100" : "text-ink-400 hover:text-ink-200")}>
      {icon}
      {label}
      {badge != null && <span className="font-mono text-[11px] text-ink-400">{badge}</span>}
    </button>
  );
}

function Navigator({ c, fields, active, shows, go, goItem }: { c: Case; fields: FieldInfo[]; active: string; shows: (id: string) => boolean; go: (id: string) => void; goItem: (n: number) => void }) {
  const dot = (list: FieldInfo[]) => {
    const e = list.filter((f) => f.prov === "error").length;
    const a = list.filter((f) => f.prov === "ai").length;
    return e ? <Count tone="red" n={e} /> : a ? <Count tone="amber" n={a} /> : list.length ? <Check size={12} className="text-emerald-600" /> : null;
  };
  const errs = c.issues.filter((i) => i.severity === "error").length;
  const entries: { id: string; label: string; right?: ReactNode }[] = [
    ...(c.regime === "KTD" ? [{ id: "changes", label: "Changes (KTD)", right: c.diff.length ? <span className="font-mono text-[11px] text-ink-400">{c.diff.length}</span> : undefined }] : []),
    { id: "parties", label: "Header & parties", right: dot(fields.filter((f) => f.section === "parties")) },
    { id: "transport", label: "Transport & delivery", right: dot(fields.filter((f) => f.section === "transport")) },
    { id: "items", label: "Commodity items", right: dot(fields.filter((f) => f.section === "items")) },
    { id: "payments", label: "Payments & totals" },
    { id: "docs", label: "Attached docs (44)", right: <span className="font-mono text-[11px] text-ink-400">{c.files.length}</span> },
    { id: "issues", label: "Validation", right: errs ? <Count tone="red" n={errs} /> : undefined },
    { id: "xml", label: "Export file" },
  ];
  return (
    <nav className="w-[180px] shrink-0 overflow-y-auto border-r border-ink-800 bg-ink-900 py-3">
      {entries.filter((e) => shows(e.id)).map((e) => (
        <div key={e.id}>
          <button
            onClick={() => go(e.id)}
            disabled={!c.declaration}
            className={cx(
              "relative flex h-8 w-full items-center gap-2 px-3 text-left text-[12.5px] disabled:opacity-40",
              active === e.id ? "font-medium text-ink-100" : "text-ink-300 hover:text-ink-100",
            )}
          >
            {active === e.id && <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-full bg-brand-500" />}
            <span className="truncate">{e.label}</span>
            <span className="ml-auto">{e.right}</span>
          </button>
          {e.id === "items" &&
            c.declaration?.items.map((it) => {
              const list = fields.filter((f) => f.item === it.box32_item_no);
              return (
                <button key={it.box32_item_no} onClick={() => goItem(it.box32_item_no)} className="flex h-7 w-full items-center gap-2 pr-3 pl-6 text-left text-[12px] text-ink-400 hover:text-ink-100">
                  <span className="font-mono text-[11px]">{String(it.box32_item_no).padStart(2, "0")}</span>
                  <span className="truncate">{it.box33_hs_code || "no HS"}</span>
                  <span className="ml-auto">{dot(list)}</span>
                </button>
              );
            })}
        </div>
      ))}
    </nav>
  );
}

function Count({ tone, n }: { tone: "red" | "amber"; n: number }) {
  return <span className={cx("rounded px-1 font-mono text-[10.5px] tnum", tone === "red" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700")}>{n}</span>;
}

/** A form field with its official box number, provenance accent and confirm action. */
function BoxField({
  id,
  box,
  label,
  span = 4,
  prov,
  message,
  onConfirm,
  onFocus,
  extra,
  children,
}: {
  id: string;
  box: string;
  label: string;
  span?: number;
  prov: Provenance;
  message?: string;
  onConfirm?: () => void;
  onFocus?: () => void;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div id={id} className={cx("min-w-0 rounded-md border-l-2 pl-2.5", PROV[prov].bar)} style={{ gridColumn: `span ${span} / span ${span}` }}
      onFocusCapture={onFocus}
      onClick={(e) => onFocus && !(e.target as HTMLElement).closest("input,select,button,textarea") && onFocus()}
    >
      <div className="mb-1 flex h-5 items-center gap-1.5 text-[12px] text-ink-300">
        <BoxTag n={box} />
        <span className="truncate font-medium">{label}</span>
        <span className="ml-auto flex items-center gap-1.5">
          {extra}
          {prov === "ai" && onConfirm ? (
            <button onClick={onConfirm} title="AI estimate (unverified). Click to accept and confirm." className="group flex items-center gap-1 rounded px-1 text-[11px] text-amber-700 hover:bg-amber-50">
              <span className="size-1.5 rounded-full bg-amber-400" />
              <span className="hidden group-hover:inline">Accept &amp; confirm</span>
            </button>
          ) : (
            <span title={PROV[prov].label} className={cx("size-1.5 rounded-full", PROV[prov].dot)} />
          )}
        </span>
      </div>
      {children}
      {prov === "error" && message && <div className="mt-1 text-[11.5px] text-rose-700">{message}</div>}
    </div>
  );
}

type ItemF = Parameters<typeof itemProv>[2];
function ItemField(props: { c: Case; n: number; f: ItemF; box: string; label: string; span: number; value: string; confirm: (k: string[]) => void; show: (box: string, value: string) => void; children: ReactNode }) {
  const p = itemProv(props.c, props.n, props.f);
  return (
    <BoxField id={`f-i${props.n}.${props.f}`} box={props.box} label={props.label} span={props.span} prov={p.prov} message={p.message} onConfirm={() => props.confirm([`i${props.n}.${props.f}`])} onFocus={() => props.show(props.box, props.value)}>
      {props.children}
    </BoxField>
  );
}

function ReadValue({ children, mono, right }: { children: ReactNode; mono?: boolean; right?: boolean }) {
  return <div className={cx("flex h-8 items-center truncate rounded-md border border-ink-800 bg-ink-850 px-2.5 text-[13px] text-ink-100", mono && "font-mono text-[12.5px] tnum", right && "justify-end")}>{children}</div>;
}

function withKey<T>(rec: Record<number, T> | undefined, k: number, v: T | null): Record<number, T> {
  const next = { ...(rec ?? {}) };
  if (v == null) delete next[k];
  else next[k] = v;
  return next;
}

function ItemCard({
  c,
  n,
  busy,
  setO,
  confirm,
  show,
}: {
  c: Case;
  n: number;
  busy: boolean;
  setO: (p: Partial<CaseOverrides>) => void;
  confirm: (keys: string[]) => void;
  show: (box: string, value: string) => void;
}) {
  const it = c.declaration!.items.find((x) => x.box32_item_no === n)!;
  const cls = c.classification.find((x) => x.line_no === n);
  const pay = c.payments?.items.find((x) => x.line_no === n);
  const o = c.overrides;
  const pv = (f: Parameters<typeof itemProv>[2]) => itemProv(c, n, f);
  const conf = cls ? Math.round(cls.confidence * 100) : null;
  const aiKeys = (["31", "34", "35", "38"] as const).filter((f) => pv(f).prov === "ai").map((f) => `i${n}.${f}`);
  return (
    <div id={`item-${n}`} className="scroll-mt-3 rounded-lg border border-ink-800 bg-ink-900">
      <div className="flex h-10 items-center gap-2 border-b border-ink-800 px-4">
        <span className="font-mono text-[12px] font-semibold whitespace-nowrap text-ink-100">Item {String(n).padStart(2, "0")}</span>
        <BoxTag n={32} />
        <span className="font-mono text-[12.5px] text-brand-300">{it.box33_hs_code || "—"}</span>
        {conf != null && o.hs_codes?.[n] == null && <Badge tone={conf >= 85 ? "green" : conf >= 70 ? "amber" : "red"}>AI {conf}%</Badge>}
        <span className="ml-auto font-mono text-[12px] whitespace-nowrap text-ink-400 tnum">Payable {fmt(pay?.total_uzs ?? null, 0)} UZS</span>
        {aiKeys.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => confirm(aiKeys)}>
            <CheckCheck size={13} /> Confirm minor fields
          </Button>
        )}
      </div>
      <div className="grid grid-cols-12 gap-x-3 gap-y-3 p-4">
        <ItemField c={c} n={n} confirm={confirm} show={show} f="31" box="31" label="Packages and description of goods" span={12} value={it.box31_description}>
          <div className="min-h-8 rounded-md border border-ink-800 bg-ink-850 px-2.5 py-1.5 text-[13px] text-ink-100">
            {it.box31_description}
            {it.box31_packages && <div className="mt-0.5 text-[12px] text-ink-400">{it.box31_packages}</div>}
          </div>
        </ItemField>
        <ItemField c={c} n={n} confirm={confirm} show={show} f="33" box="33" label="HS / TN VED code" span={3} value={it.box33_hs_code}>
          <CommitInput
            value={it.box33_hs_code}
            disabled={busy}
            className="font-mono tracking-wider"
            validate={(v) => /^\d{10}$/.test(v)}
            onCommit={(v) => setO({ hs_codes: withKey(o.hs_codes, n, v && /^\d{10}$/.test(v) ? v : null) })}
          />
        </ItemField>
        <ItemField c={c} n={n} confirm={confirm} show={show} f="34" box="34" label="Origin" span={3} value={it.box34_origin}>
          <ReadValue mono>{it.box34_origin || "—"}</ReadValue>
        </ItemField>
        <BoxField id={`f-i${n}.37`} box="37" label="Procedure" span={2} prov="verified">
          <ReadValue mono>{it.box37_procedure}</ReadValue>
        </BoxField>
        <BoxField id={`f-i${n}.41`} box="41" label="Supplementary units" span={4} prov="verified">
          <ReadValue mono right>{it.box41_supp_units ?? "—"}</ReadValue>
        </BoxField>
        <ItemField c={c} n={n} confirm={confirm} show={show} f="35" box="35" label="Gross weight, kg" span={4} value={String(it.box35_gross_kg ?? "")}>
          <ReadValue mono right>{fmt(it.box35_gross_kg, 3)}</ReadValue>
        </ItemField>
        <ItemField c={c} n={n} confirm={confirm} show={show} f="38" box="38" label="Net weight, kg" span={4} value={String(it.box38_net_kg ?? "")}>
          <ReadValue mono right>{fmt(it.box38_net_kg, 3)}</ReadValue>
        </ItemField>
        <ItemField c={c} n={n} confirm={confirm} show={show} f="42" box="42" label={`Item price, ${c.payments?.currency ?? ""}`} span={4} value={String(it.box42_price)}>
          <ReadValue mono right>{fmt(it.box42_price)}</ReadValue>
        </ItemField>
        <ItemField c={c} n={n} confirm={confirm} show={show} f="45" box="45" label="Customs value, UZS" span={4} value={String(it.box45_customs_value_uzs)}>
          <ReadValue mono right>{fmt(it.box45_customs_value_uzs)}</ReadValue>
        </ItemField>
        <BoxField id={`f-i${n}.46`} box="46" label="Statistical value, USD" span={4} prov="verified">
          <ReadValue mono right>{fmt(it.box46_statistical_value_usd)}</ReadValue>
        </BoxField>
        <BoxField id={`f-i${n}.43`} box="43" label="Valuation method" span={4} prov="verified">
          <ReadValue mono>{it.box43_valuation_method}</ReadValue>
        </BoxField>
        <ItemField c={c} n={n} confirm={confirm} show={show} f="duty" box="47" label={c.base_regime === "EX10" ? "Export duty, %" : "Import duty, %"} span={3} value={String(o.duty_rates?.[n] ?? cls?.duty_rate_pct ?? "")}>
          <CommitInput numeric disabled={busy} value={o.duty_rates?.[n] ?? cls?.duty_rate_pct ?? null} validate={(v) => Number.isFinite(Number(v))} onCommit={(v) => setO({ duty_rates: withKey(o.duty_rates, n, v == null ? null : Number(v)) })} />
        </ItemField>
        <ItemField c={c} n={n} confirm={confirm} show={show} f="excise" box="47" label="Excise, %" span={3} value={String(o.excise_rates?.[n] ?? cls?.excise_rate_pct ?? "")}>
          <CommitInput numeric disabled={busy} placeholder="0" value={o.excise_rates?.[n] ?? cls?.excise_rate_pct ?? null} validate={(v) => Number.isFinite(Number(v))} onCommit={(v) => setO({ excise_rates: withKey(o.excise_rates, n, v == null ? null : Number(v)) })} />
        </ItemField>
        <div className="col-span-6 min-w-0 pt-6 text-[12px] text-ink-400">
          Rate source:{" "}
          {cls?.rate_source?.startsWith("http") ? (
            <a className="text-brand-300 underline" href={cls.rate_source} onClick={(e) => { e.preventDefault(); api().openExternal(cls.rate_source!); }}>
              web
            </a>
          ) : (
            pay?.lines[0]?.source ?? cls?.rate_source ?? "—"
          )}
        </div>
        {cls && (cls.alternatives.length > 0 || cls.non_tariff.length > 0 || cls.reasoning) && (
          <div className="col-span-12 space-y-1 rounded-md bg-ink-850 px-3 py-2 text-[12px] text-ink-300">
            {cls.reasoning && (
              <div>
                <span className="text-ink-400">{cls.tnved_description}.</span> {cls.reasoning}
              </div>
            )}
            {cls.alternatives.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-ink-400">Alternatives:</span>
                {cls.alternatives.map((a) => (
                  <button key={a.code} disabled={busy} title={a.why} onClick={() => setO({ hs_codes: withKey(o.hs_codes, n, a.code) })} className="rounded border border-ink-800 bg-ink-900 px-1.5 font-mono text-[11px] text-ink-200 hover:border-brand-500">
                    {a.code}
                  </button>
                ))}
              </div>
            )}
            {cls.non_tariff.length > 0 && <div className="text-amber-800">Permits: {cls.non_tariff.join("; ")}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function Payments({ c, setO, busy }: { c: Case; setO: (p: Partial<CaseOverrides>) => void; busy: boolean }) {
  const p = c.payments;
  const o = c.overrides;
  const lines = p ? p.items.flatMap((ip) => ip.lines.map((l) => ({ item: ip.line_no as number | null, l }))).concat([p.fee, ...(p.extra_fees ?? [])].map((l) => ({ item: null, l }))) : [];
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-ink-800 bg-ink-900 p-4">
        <div className="grid grid-cols-12 gap-3">
          <Labeled span={3} label={`[23] CBU rate, UZS / ${p?.currency ?? c.shipment?.invoice.currency ?? "unit"}`}>
            <CommitInput numeric disabled={busy} value={o.exchange_rate ?? null} placeholder={p ? String(p.exchange_rate) : "auto (cbu.uz)"} onCommit={(v) => setO({ exchange_rate: v == null ? null : Number(v) })} />
          </Labeled>
          <Labeled span={3} label="[46] USD rate">
            <CommitInput numeric disabled={busy} value={o.usd_rate ?? null} placeholder={p?.usd_rate ? String(p.usd_rate) : "auto"} onCommit={(v) => setO({ usd_rate: v == null ? null : Number(v) })} />
          </Labeled>
          <Labeled span={3} label="Declaration date (rate date)">
            <CommitInput disabled={busy} value={o.declaration_date ?? null} placeholder={p?.rate_date ?? "YYYY-MM-DD"} className="font-mono" validate={(v) => /^\d{4}-\d{2}-\d{2}$/.test(v)} onCommit={(v) => setO({ declaration_date: v })} />
          </Labeled>
          <Labeled span={3} label="Freight to border, UZS">
            <CommitInput numeric disabled={busy} value={o.freight_uzs_to_border ?? null} placeholder="from documents" onCommit={(v) => setO({ freight_uzs_to_border: v == null ? null : Number(v) })} />
          </Labeled>
          <Labeled span={3} label="[29] Customs post">
            <CommitInput disabled={busy} value={o.customs_post_code ?? null} placeholder="Appendix 4 code" className="font-mono" onCommit={(v) => setO({ customs_post_code: v })} />
          </Labeled>
          <Labeled span={3} label="[24] Transaction nature">
            <select className={cx(inputCls, "font-mono")} disabled={busy} value={o.transaction_nature_code ?? ""} onChange={(e) => setO({ transaction_nature_code: e.target.value || null })}>
              <option value="">01 (default)</option>
              {Object.entries(TRANSACTION_NATURE).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => (
                <option key={k} value={k}>
                  {k} · {v}
                </option>
              ))}
            </select>
          </Labeled>
          {c.base_regime === "IM40" && (
            <Labeled span={6} label="Origin treatment (duty)">
              <select className={inputCls} disabled={busy} value={o.origin_treatment ?? ""} onChange={(e) => setO({ origin_treatment: (e.target.value || null) as CaseOverrides["origin_treatment"] })}>
                <option value="">Auto ({p?.origin_treatment === "preferential" ? "preferential, CIS certificate found" : "MFN"})</option>
                <option value="mfn">MFN rates</option>
                <option value="preferential">Preferential origin (CIS ST-1): 0% duty</option>
                <option value="non_mfn">Non-MFN country: duty ×2</option>
              </select>
            </Labeled>
          )}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-x-6 border-t border-ink-800">
          <ToggleRow title="Preliminary declaration" sub="−20% clearance fee" checked={!!o.preliminary} onChange={(v) => setO({ preliminary: v })} disabled={busy} />
          <ToggleRow title="After hours / off-site" sub="+25% BRV, code 12" checked={!!o.after_hours} onChange={(v) => setO({ after_hours: v })} disabled={busy} />
          <ToggleRow title="Processing / transit" sub="25% BRV, code 11" checked={!!o.transit_processing} onChange={(v) => setO({ transit_processing: v })} disabled={busy} />
        </div>
        {p && <div className="mt-1 text-[11.5px] text-ink-400">Exchange rate source: {p.rate_source}{p.rate_date ? ` · ${p.rate_date}` : ""}</div>}
      </div>

      {!p ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-800">Payments not calculated yet. Enter the CBU rate above if cbu.uz could not be reached.</div>
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
            <table className="w-full table-fixed text-[12.5px]">
              <thead className="bg-ink-750 text-[11.5px] text-ink-400">
                <tr className="h-8 text-left">
                  <th className="w-12 px-3 font-medium">Item</th>
                  <th className="w-12 px-2 font-medium">Code</th>
                  <th className="px-2 font-medium">Payment type</th>
                  <th className="w-32 px-2 text-right font-medium">Tax base, UZS</th>
                  <th className="w-24 px-2 text-right font-medium">Rate</th>
                  <th className="w-32 px-2 text-right font-medium">Amount, UZS</th>
                  <th className="w-12 px-2 font-medium">СП</th>
                  <th className="w-24 px-3 font-medium">Source</th>
                </tr>
              </thead>
              <tbody>
                {lines.map(({ item, l }, i) => (
                  <tr key={i} className="h-9 border-t border-ink-800">
                    <td className="px-3 font-mono text-[12px] text-ink-400">{item == null ? "—" : String(item).padStart(2, "0")}</td>
                    <td className="px-2 font-mono text-[12px] text-ink-100">{l.code}</td>
                    <td className="truncate px-2 text-ink-200">{l.name}</td>
                    <td className="px-2 text-right font-mono text-[12px] text-ink-300 tnum">{fmt(l.base_uzs)}</td>
                    <td className="px-2 text-right font-mono text-[12px] text-ink-200 tnum" title={l.rate_label}>
                      <span className="block truncate">{l.rate_label}</span>
                    </td>
                    <td className="px-2 text-right font-mono text-[12px] font-medium text-ink-100 tnum">{fmt(l.amount_uzs)}</td>
                    <td className="px-2 font-mono text-[12px] text-ink-300">{l.method}</td>
                    <td className="px-3">
                      <Badge tone={l.source === "declarant" ? "blue" : l.verified ? "green" : "amber"} title={l.source ?? ""}>
                        {sourceLabel(l)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-1 gap-3">
            <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
              <div className="flex h-8 items-center bg-ink-750 px-3 text-[11.5px] font-medium text-ink-400">
                <BoxTag n="B" /> <span className="ml-1.5 whitespace-nowrap">Totals by payment code</span>
              </div>
              {Object.entries(p.totals).map(([code, amount]) => {
                const name = allLines(c).find((l) => l.code === code)?.name;
                return (
                  <div key={code} className="flex h-9 items-center gap-2 border-t border-ink-800 px-3 text-[12.5px]">
                    <span className="w-6 font-mono text-[12px] text-ink-400">{code}</span>
                    <span className="min-w-0 flex-1 truncate text-ink-200">{name}</span>
                    <select
                      title="Payment method (СП)"
                      value={o.payment_methods?.[code] ?? "БН"}
                      disabled={busy}
                      onChange={(e) => setO({ payment_methods: { ...o.payment_methods, [code]: e.target.value as PaymentMethod } })}
                      className="h-7 w-48 rounded-md border border-ink-800 bg-ink-900 px-1.5 font-mono text-[12px] text-ink-200 outline-none focus:border-brand-500"
                    >
                      {Object.entries(METHODS).map(([m, label]) => (
                        <option key={m} value={m} title={label}>
                          {m} · {label}
                        </option>
                      ))}
                    </select>
                    <span className="w-32 text-right font-mono text-[12px] text-ink-100 tnum">{fmt(amount)}</span>
                  </div>
                );
              })}
              <div className="flex h-10 items-center border-t border-ink-800 bg-ink-850 px-3 text-[13px] font-semibold">
                <span className="whitespace-nowrap">Total payable</span>
                <span className="ml-auto font-mono whitespace-nowrap tnum">{fmt(p.grand_total_uzs)} UZS</span>
              </div>
            </div>
            <div className="rounded-lg border border-ink-800 bg-ink-900 p-3 text-[12px] text-ink-300">
              <div className="mb-1.5 font-medium text-ink-200">Notes</div>
              <ul className="space-y-1">
                {p.notes.map((n, i) => (
                  <li key={i} className="flex gap-1.5">
                    <Info size={12} className="mt-0.5 shrink-0 text-ink-400" /> {n}
                  </li>
                ))}
                <li className="flex gap-1.5">
                  <Info size={12} className="mt-0.5 shrink-0 text-ink-400" /> Codes: Instruction 2773, Annex 13. СП: БН cashless, КТ cash, УН conditional, ОО exempt, ОП deferred.
                </li>
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Labeled({ span, label, children }: { span: number; label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0" style={{ gridColumn: `span ${span} / span ${span}` }}>
      <span className="mb-1 block truncate text-[12px] font-medium text-ink-300">{label}</span>
      {children}
    </label>
  );
}

function Docs({ c, onRemove, show }: { c: Case; onRemove: (id: string) => void; show: (name: string) => void }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
      <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
        <div className="flex h-8 items-center bg-ink-750 px-3 text-[11.5px] font-medium text-ink-400">Files</div>
        {c.files.map((f) => {
          const doc = c.shipment?.documents.find((d) => d.file_name === f.name);
          return (
            <div key={f.id} className="flex h-11 items-center gap-2 border-t border-ink-800 px-3">
              <FileText size={14} className="shrink-0 text-ink-400" />
              <div className="min-w-0 flex-1">
                <button className="block max-w-full truncate text-left text-[12.5px] text-ink-100 hover:underline" onClick={() => show(f.name)}>
                  {f.name}
                </button>
                <div className="truncate text-[11px] text-ink-400">{doc ? `${doc.doc_type.replace(/_/g, " ")}${doc.number ? ` · ${doc.number}` : ""}${doc.date ? ` · ${doc.date}` : ""}` : f.kind}</div>
              </div>
              <button className="text-[11px] text-ink-400 hover:text-rose-700" onClick={() => onRemove(f.id)}>
                Remove
              </button>
            </div>
          );
        })}
      </div>
      <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
        <div className="flex h-8 items-center bg-ink-750 px-3 text-[11.5px] font-medium text-ink-400">Clearance checklist</div>
        {c.checklist.map((it) => (
          <div key={it.id} className="flex items-start gap-2 border-t border-ink-800 px-3 py-2 text-[12.5px]">
            {it.status === "done" && <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />}
            {it.status === "missing" && <XCircle size={14} className="mt-0.5 shrink-0 text-rose-600" />}
            {it.status === "todo" && <Circle size={14} className="mt-0.5 shrink-0 text-ink-500" />}
            {it.status === "check" && <CircleHelp size={14} className="mt-0.5 shrink-0 text-amber-600" />}
            <div className="min-w-0">
              <div className="text-ink-100">{it.label}</div>
              {it.detail && <div className="text-[11.5px] text-ink-400">{it.detail}</div>}
            </div>
          </div>
        ))}
        {c.declaration && (
          <div className="border-t border-ink-800 px-3 py-2 text-[11.5px] text-ink-400">
            <BoxTag n={44} /> {[...new Set(c.declaration.items.flatMap((i) => i.box44_documents))].join("; ") || "—"}
          </div>
        )}
      </div>
    </div>
  );
}

function Issues({ c }: { c: Case }) {
  if (c.issues.length === 0)
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[12.5px] text-emerald-800">
        <CheckCircle2 size={14} /> No validation findings.
      </div>
    );
  const order = { error: 0, warning: 1, info: 2 };
  return (
    <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
      {[...c.issues]
        .sort((a, b) => order[a.severity] - order[b.severity])
        .map((i) => (
          <div key={i.id} className={cx("flex items-start gap-2.5 border-t border-l-2 border-ink-800 px-3 py-2 text-[12.5px] first:border-t-0", i.severity === "error" ? "border-l-rose-500" : i.severity === "warning" ? "border-l-amber-400" : "border-l-ink-700")}>
            {i.severity === "error" && <XCircle size={14} className="mt-0.5 shrink-0 text-rose-600" />}
            {i.severity === "warning" && <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />}
            {i.severity === "info" && <Info size={14} className="mt-0.5 shrink-0 text-ink-400" />}
            <div className="min-w-0 flex-1">
              <div className="text-ink-100">{i.message}</div>
              {i.fix && <div className="mt-0.5 text-ink-400">{i.fix}</div>}
            </div>
            {i.box && <span className="font-mono text-[11px] text-ink-400">[{i.box}]</span>}
            <span className="w-16 text-right text-[11px] text-ink-400">{i.source}</span>
          </div>
        ))}
    </div>
  );
}

const XML_FILLABLE: Record<string, { label: string; key: keyof CaseOverrides; placeholder: string; date?: boolean }> = {
  P104T1: { label: "Arrival date of the goods", key: "arrival_date", placeholder: "YYYY-MM-DD", date: true },
  P210T1: { label: "Declarant's GTD sequence No. (this year)", key: "declarant_seq_no", placeholder: "e.g. 000123" },
  P5T5: { label: "Vehicle registration country", key: "vehicle_country", placeholder: "ISO code, e.g. UZ" },
  P78T1: { label: "Principal (Box 50)", key: "principal_info", placeholder: "Name, STIR" },
  P79T1: { label: "Responsible for storing the goods", key: "storage_responsible", placeholder: "Name, address" },
  P208T1: { label: "Power of attorney", key: "poa_info", placeholder: "No., date, valid until" },
};
const XML_IN_SETTINGS = new Set(["P39T1", "P40T1", "P41T1", "P84T1", "P86T1", "P209T1", "P87T1"]);

function XmlView({ c, setO }: { c: Case; setO: (p: Partial<CaseOverrides>) => void }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  if (!c.xml) return <div className="text-[12px] text-ink-400">No XML yet.</div>;
  const ck = c.xml_check;
  const grouped = new Map<string, { desc: string; n: number }>();
  for (const m of ck?.missing ?? []) grouped.set(m.el, { desc: m.desc, n: (grouped.get(m.el)?.n ?? 0) + 1 });
  const fillable = Object.entries(XML_FILLABLE).filter(([el]) => grouped.has(el) || c.overrides[XML_FILLABLE[el].key]);
  return (
    <div className="space-y-3">
      {ck && (
        <div className="rounded-lg border border-ink-800 bg-ink-900">
          <div className="flex h-9 items-center gap-2 border-b border-ink-800 px-3">
            <span className="text-[12.5px] font-medium text-ink-200">Customs XML check</span>
            <Badge tone={grouped.size ? "amber" : "green"}>{grouped.size ? `${ck.missing.length} required empty` : "All required fields filled"}</Badge>
            {ck.too_long.length > 0 && <Badge tone="red">{ck.too_long.length} too long</Badge>}
            <span className="ml-auto font-mono text-[11px] text-ink-400">{ck.filled} fields filled</span>
          </div>
          <div className="space-y-3 p-3">
            {fillable.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {fillable.map(([el, f]) => (
                  <label key={el} className="block">
                    <span className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-ink-300">
                      <span className="font-mono text-[11px] text-ink-400">{el}</span> {f.label}
                    </span>
                    <CommitInput
                      value={(c.overrides[f.key] as string | null | undefined) ?? null}
                      placeholder={f.placeholder}
                      className="font-mono"
                      validate={f.date ? (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) : undefined}
                      onCommit={(v) => setO({ [f.key]: v } as Partial<CaseOverrides>)}
                    />
                  </label>
                ))}
              </div>
            )}
            {grouped.size > 0 && (
              <table className="w-full table-fixed text-[12px]">
                <thead className="text-left text-[11px] text-ink-400">
                  <tr>
                    <th className="w-20 py-1 font-medium">Element</th>
                    <th className="py-1 font-medium">Required by the spec, empty in this draft</th>
                    <th className="w-36 py-1 font-medium">Where to fill it</th>
                  </tr>
                </thead>
                <tbody>
                  {[...grouped].map(([el, g]) => (
                    <tr key={el} className="border-t border-ink-800 align-top">
                      <td className="py-1.5 font-mono text-ink-100">{el}</td>
                      <td className="py-1.5 pr-2 text-ink-200">
                        {g.desc}
                        {g.n > 1 && <span className="text-ink-400"> · ×{g.n}</span>}
                      </td>
                      <td className="py-1.5 text-ink-400">{XML_FILLABLE[el] ? "Above" : XML_IN_SETTINGS.has(el) ? "Settings → Broker profile" : el === "P230T1" || el === "P231T1" || (c.regime === "KTD" && ["P19T1", "P20T1", "P21T1"].includes(el)) ? "Changes tab" : el === "P19T1" ? "Box 29" : el === "P2T1" ? "Assigned by ED1" : "Not yet supported"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {ck.too_long.length > 0 && (
              <div className="space-y-1 text-[12px]">
                {ck.too_long.map((t) => (
                  <div key={t.path} className="text-rose-700">
                    <span className="font-mono">{t.el}</span> {t.desc}: {t.len} characters, the spec allows {t.max}.
                  </div>
                ))}
              </div>
            )}
            <details className="text-[11.5px] text-ink-400">
              <summary className="cursor-pointer text-ink-300">Assumptions in this export ({ck.assumptions.length})</summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {ck.assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </details>
          </div>
        </div>
      )}
      <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
        <div className="flex h-9 items-center gap-2 border-b border-ink-800 px-3">
          <Badge tone="blue">{c.regime === "KTD" ? "KTDXML" : "GTDXML"}</Badge>
          <span className="truncate text-[11.5px] text-ink-400">Customs Committee electronic format (2023 spec)</span>
          <div className="ml-auto flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setOpen((v) => !v)}>
              {open ? "Hide raw XML" : "Show raw XML"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                navigator.clipboard.writeText(c.xml!);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            >
              <Copy size={12} /> {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
        {open && <pre className="max-h-[640px] overflow-auto bg-ink-850 p-3 font-mono text-[11px] leading-relaxed text-ink-200">{c.xml}</pre>}
      </div>
    </div>
  );
}

function Waiting({ c, busy, onRun }: { c: Case; busy: boolean; onRun: () => void }) {
  if (!busy)
    return (
      <Empty icon={<FileText size={26} />} title="No draft yet">
        {c.regime === "KTD" ? "This correction has no source draft." : "Run the agents to extract the documents and build the draft."}
        {c.regime !== "KTD" && (
          <div className="mt-3">
            <Button variant="primary" size="sm" disabled={!c.files.length} onClick={onRun}>
              Run agents
            </Button>
          </div>
        )}
      </Empty>
    );
  const step = c.runs.at(-1)?.steps.find((s) => s.status === "running");
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-[13px] text-ink-300">
        <Loader2 size={15} className="animate-spin text-brand-400" />
        <span className="shimmer font-medium">{step?.title ?? "Agents are working"}</span>
        <span className="text-ink-400">· the form fills in when they finish</span>
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid animate-pulse grid-cols-12 gap-3 rounded-lg border border-ink-800 bg-ink-900 p-4">
          {[6, 6, 3, 3, 3, 3].map((s, j) => (
            <div key={j} style={{ gridColumn: `span ${s} / span ${s}` }}>
              <div className="mb-1.5 h-3 w-24 rounded bg-ink-750" />
              <div className="h-8 rounded-md bg-ink-750" />
            </div>
          ))}
        </div>
      ))}
      <ProvLegend />
    </div>
  );
}

export function ProvLegend() {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-ink-400">
      <ProvBadge p="verified" /> tariff table or fixed rule
      <ProvBadge p="ai" /> read or estimated by AI
      <ProvBadge p="confirmed" /> checked or typed by you
      <ProvBadge p="error" /> blocks signing
    </div>
  );
}
