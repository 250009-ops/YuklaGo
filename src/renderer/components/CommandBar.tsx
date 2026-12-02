import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, FileCode2, FilePenLine, FileText, Hash, Library, Plus, Scale, Search, Settings2, Table2 } from "lucide-react";
import type { Case } from "../../shared/types";
import { BOX_LABELS, caseRef } from "../lib/model";
import { Kbd, RegimeBadge, cx } from "./ui";

export interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  group: string;
  run: () => void;
}

const ITEM_BOXES: Record<string, string> = { "31": "Description", "33": "HS code", "34": "Origin", "35": "Gross weight", "38": "Net weight", "42": "Item price", "45": "Customs value", "46": "Statistical value", "47": "Payments" };

export function CommandBar({
  open,
  onClose,
  cases,
  current,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  cases: Case[];
  current: Case | null;
  actions: {
    openCase: (id: string) => void;
    newCase: () => void;
    jump: (target: string) => void;
    correction: () => void;
    exportFile: (k: "xml" | "pdf") => void;
    tariff: (q?: string) => void;
    settings: (section: string) => void;
  };
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const list = useMemo<Command[]>(() => {
    const s = q.trim().toLowerCase();
    const out: Command[] = [];
    const boxNum = s.replace(/^(box|графа|графа|g)\s*/i, "").match(/^(\d{1,2}|b)$/i)?.[1];
    if (current?.declaration) {
      if (boxNum) {
        const n = boxNum.toUpperCase();
        if (n in current.declaration.boxes) out.push({ id: `box-${n}`, label: `Box ${n} · ${BOX_LABELS[n] ?? ""}`, hint: current.declaration.boxes[n], icon: <Hash size={14} />, group: "Jump to box", run: () => actions.jump(`f-b${n}`) });
        if (n in ITEM_BOXES) for (const it of current.declaration.items) out.push({ id: `box-${n}-${it.box32_item_no}`, label: `Box ${n} · ${ITEM_BOXES[n]} · item ${it.box32_item_no}`, icon: <Hash size={14} />, group: "Jump to box", run: () => actions.jump(n === "47" ? "sec-payments" : `f-i${it.box32_item_no}.${n}`) });
        if (n === "B" || n === "47") out.push({ id: "box-B", label: "Box 47 / B · Payments & totals", icon: <Hash size={14} />, group: "Jump to box", run: () => actions.jump("sec-payments") });
        if (n === "44") out.push({ id: "box-44", label: "Box 44 · Attached documents", icon: <Hash size={14} />, group: "Jump to box", run: () => actions.jump("sec-docs") });
      }
      const sections: [string, string][] = [
        ["parties", "Header & parties"],
        ["transport", "Transport & delivery"],
        ["items", "Commodity items"],
        ["payments", "Payments & totals"],
        ["docs", "Attached documents"],
        ["issues", "Validation findings"],
        ["xml", "XML preview"],
        ...(current.regime === "KTD" ? ([["changes", "Changes (KTD)"]] as [string, string][]) : []),
      ];
      for (const [id, label] of sections) out.push({ id: `sec-${id}`, label: `Go to ${label}`, icon: <ArrowRight size={14} />, group: "This case", run: () => actions.jump(`sec-${id}`) });
      if (current.regime !== "KTD") out.push({ id: "ktd", label: "Start KTD correction", icon: <FilePenLine size={14} />, group: "This case", run: actions.correction });
      if (current.xml) out.push({ id: "xml", label: "Export XML", icon: <FileCode2 size={14} />, group: "This case", run: () => actions.exportFile("xml") });
      out.push({ id: "pdf", label: "Export PDF draft", icon: <FileText size={14} />, group: "This case", run: () => actions.exportFile("pdf") });
    }
    const digits = s.replace(/\s/g, "");
    if (/^\d{4,10}$/.test(digits)) out.push({ id: "tnved", label: `Look up TN VED ${digits}`, icon: <Library size={14} />, group: "Tariff", run: () => actions.tariff(digits) });
    out.push({ id: "new", label: "New case", icon: <Plus size={14} />, group: "General", run: actions.newCase });
    out.push({ id: "cases", label: "All cases", icon: <Table2 size={14} />, group: "General", run: () => actions.openCase("") });
    out.push({ id: "tariff", label: "Tariff library", icon: <Library size={14} />, group: "General", run: () => actions.tariff() });
    out.push({ id: "rules", label: "Payment rules", icon: <Scale size={14} />, group: "General", run: () => actions.settings("base") });
    out.push({ id: "settings", label: "Settings", icon: <Settings2 size={14} />, group: "General", run: () => actions.settings("ai") });
    for (const c of cases.slice(0, 200))
      out.push({ id: `case-${c.id}`, label: c.title, hint: caseRef(c), icon: <RegimeBadge regime={c.regime} />, group: "Cases", run: () => actions.openCase(c.id) });
    if (!s || boxNum) return out.filter((x) => (s ? true : x.group !== "Cases" || out.indexOf(x) < 40));
    return out.filter((x) => `${x.label} ${x.hint ?? ""}`.toLowerCase().includes(s) || x.group === "Jump to box" || x.id === "tnved");
  }, [q, cases, current, actions]);

  useEffect(() => setSel(0), [q]);
  if (!open) return null;
  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    c.run();
  };
  let lastGroup = "";
  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/25 pt-[12vh]" onMouseDown={onClose}>
      <div className="fade-up flex h-fit max-h-[60vh] w-[600px] flex-col overflow-hidden rounded-lg border border-ink-800 bg-ink-900 shadow-2xl shadow-slate-900/15" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex h-11 items-center gap-2 border-b border-ink-800 px-3">
          <Search size={15} className="text-ink-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((v) => Math.min(list.length - 1, v + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((v) => Math.max(0, v - 1));
              } else if (e.key === "Enter") run(list[sel]);
              else if (e.key === "Escape") onClose();
            }}
            placeholder={current ? "Box number (e.g. 33), TN VED code, command or case…" : "TN VED code, command or case…"}
            className="h-full flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink-500"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div className="overflow-y-auto p-1">
          {list.length === 0 && <div className="px-3 py-6 text-center text-[12.5px] text-ink-400">No matches</div>}
          {list.map((c, i) => {
            const head = c.group !== lastGroup;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {head && <div className="px-2.5 pt-2 pb-1 text-[11px] font-medium tracking-wide text-ink-400 uppercase">{c.group}</div>}
                <button
                  onMouseEnter={() => setSel(i)}
                  onClick={() => run(c)}
                  className={cx("flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px]", i === sel ? "bg-ink-750 text-ink-100" : "text-ink-200")}
                >
                  <span className="flex w-12 shrink-0 justify-center text-ink-400">{c.icon}</span>
                  <span className="truncate">{c.label}</span>
                  {c.hint && <span className="ml-auto max-w-56 truncate font-mono text-[11px] text-ink-400">{c.hint}</span>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
