import { useEffect, useRef, useState } from "react";
import {
  Calculator,
  Check,
  ChevronRight,
  CircleDashed,
  FileCode2,
  FileSearch,
  FileSignature,
  Globe,
  Loader2,
  PenLine,
  ShieldCheck,
  Tags,
  UserCheck,
  Wrench,
  X,
  AlertTriangle,
  Info,
  Minus,
} from "lucide-react";
import type { AgentId, AgentStep, Run } from "../../shared/types";
import { duration } from "../lib/api";
import { cx } from "./ui";

export const AGENTS: Record<AgentId, { name: string; icon: typeof Check; color: string; kind: "ai" | "tool" }> = {
  intake: { name: "Intake agent", icon: FileSearch, color: "text-sky-700", kind: "ai" },
  classifier: { name: "HS classifier", icon: Tags, color: "text-violet-700", kind: "ai" },
  compliance: { name: "Contract checker", icon: FileSignature, color: "text-amber-700", kind: "ai" },
  valuation: { name: "Valuation tool", icon: Calculator, color: "text-emerald-700", kind: "tool" },
  drafter: { name: "Drafting agent", icon: PenLine, color: "text-pink-700", kind: "ai" },
  validator: { name: "Validator", icon: ShieldCheck, color: "text-teal-700", kind: "tool" },
  exporter: { name: "XML exporter", icon: FileCode2, color: "text-orange-700", kind: "tool" },
  reviewer: { name: "Reviewer", icon: UserCheck, color: "text-brand-300", kind: "ai" },
  assistant: { name: "Assistant", icon: UserCheck, color: "text-brand-300", kind: "ai" },
};

function StatusIcon({ s }: { s: AgentStep["status"] }) {
  if (s === "running") return <Loader2 size={15} className="animate-spin text-sky-700" />;
  if (s === "done") return <Check size={15} className="text-emerald-600" />;
  if (s === "error") return <X size={15} className="text-red-600" />;
  if (s === "skipped") return <Minus size={15} className="text-ink-500" />;
  return <CircleDashed size={15} className="text-ink-600" />;
}

function Step({ step, last }: { step: AgentStep; last: boolean }) {
  const meta = AGENTS[step.agent];
  const [open, setOpen] = useState(step.status === "running");
  const [, tick] = useState(0);
  const thinkRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (step.status === "running") setOpen(true);
    if (step.status === "done") setOpen(false);
  }, [step.status]);
  useEffect(() => {
    if (step.status !== "running") return;
    const t = window.setInterval(() => tick((x) => x + 1), 500);
    return () => window.clearInterval(t);
  }, [step.status]);
  useEffect(() => {
    if (thinkRef.current) thinkRef.current.scrollTop = thinkRef.current.scrollHeight;
  }, [step.thinking]);
  const Icon = meta.icon;
  const hasDetail = !!(step.thinking || step.log.length || step.error);
  return (
    <div className="relative flex gap-3">
      <div className="flex flex-col items-center">
        <div
          className={cx(
            "z-10 flex size-7 shrink-0 items-center justify-center rounded-lg border",
            step.status === "running" ? "border-sky-500/40 bg-sky-500/10" : "border-ink-700 bg-ink-850",
          )}
        >
          <Icon size={14} className={step.status === "pending" ? "text-ink-500" : meta.color} />
        </div>
        {!last && <div className="w-px flex-1 bg-ink-700/70" />}
      </div>
      <div className="min-w-0 flex-1 pb-3">
        <button className="flex w-full items-center gap-2 text-left" onClick={() => hasDetail && setOpen((o) => !o)}>
          <span className={cx("text-[13.5px] font-medium", step.status === "running" ? "shimmer" : step.status === "pending" ? "text-ink-500" : "text-ink-100")}>
            {step.title}
          </span>
          <span className="text-[11px] text-ink-500">{meta.name}{meta.kind === "tool" ? " · deterministic" : ""}</span>
          <span className="ml-auto flex items-center gap-2 text-[11px] text-ink-500">
            {step.started_at && duration(step.started_at, step.finished_at)}
            <StatusIcon s={step.status} />
            {hasDetail && <ChevronRight size={13} className={cx("transition-transform", open && "rotate-90")} />}
          </span>
        </button>
        {step.output_summary && <div className="mt-0.5 text-[12.5px] text-ink-300">{step.output_summary}</div>}
        {step.error && <div className="mt-1 rounded-md border border-red-500/25 bg-red-500/5 px-2.5 py-1.5 text-[12.5px] text-red-800">{step.error}</div>}
        {open && hasDetail && (
          <div className="fade-up mt-2 space-y-1.5 rounded-lg border border-ink-800 bg-ink-850 p-2.5">
            {step.thinking && (
              <div ref={thinkRef} className="max-h-40 overflow-y-auto text-[12.5px] leading-relaxed whitespace-pre-wrap text-ink-400 italic">
                {step.thinking}
              </div>
            )}
            {step.log.map((l, i) => (
              <div key={i} className="flex items-start gap-1.5 font-mono text-[11.5px] text-ink-300">
                {l.kind === "tool" && <Wrench size={12} className="mt-0.5 shrink-0 text-emerald-700" />}
                {l.kind === "search" && <Globe size={12} className="mt-0.5 shrink-0 text-sky-700" />}
                {l.kind === "warn" && <AlertTriangle size={12} className="mt-0.5 shrink-0 text-amber-700" />}
                {(l.kind === "info" || l.kind === "result") && <Info size={12} className="mt-0.5 shrink-0 text-ink-500" />}
                <span className="break-all">{l.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function RunCard({ run }: { run: Run }) {
  const done = run.steps.filter((s) => s.status === "done").length;
  const total = run.steps.length;
  return (
    <div className="fade-up rounded-2xl border border-ink-800 bg-ink-850 p-4">
      <div className="mb-3 flex items-center gap-2">
        <div className="text-[13px] font-semibold text-ink-100">Agent team</div>
        <div className="text-[12px] text-ink-400">
          {run.status === "running" ? `working · ${done}/${total}` : run.status === "done" ? `finished in ${duration(run.started_at, run.finished_at)}` : run.status}
        </div>
        <div className="ml-auto h-1 w-28 overflow-hidden rounded-full bg-ink-800">
          <div
            className={cx("h-full rounded-full transition-all duration-500", run.status === "error" ? "bg-red-400" : "bg-brand-400")}
            style={{ width: `${(done / total) * 100}%` }}
          />
        </div>
      </div>
      {run.steps.map((s, i) => (
        <Step key={s.id} step={s} last={i === run.steps.length - 1} />
      ))}
    </div>
  );
}
