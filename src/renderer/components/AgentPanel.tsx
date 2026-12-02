import { useEffect, useRef, useState } from "react";
import { ArrowUp, Paperclip, Play, Square } from "lucide-react";
import type { Case } from "../../shared/types";
import { ReviewCard, type ReviewNav } from "./ReviewCard";
import { Markdown } from "../lib/markdown";
import { AGENTS, RunCard } from "./RunCard";
import { Button } from "./ui";

export function AgentPanel({
  c,
  busy,
  onSend,
  onRun,
  onCancel,
  onPick,
  nav,
}: {
  c: Case;
  busy: boolean;
  onSend: (t: string) => void;
  onRun: () => void;
  onCancel: () => void;
  onPick: () => void;
  nav?: ReviewNav;
}) {
  const [text, setText] = useState("");
  const feedRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const size = c.messages.reduce((a, m) => a + m.text.length, 0) + c.runs.reduce((a, r) => a + r.steps.reduce((b, s) => b + s.thinking.length + s.log.length, 0), 0);
  useEffect(() => {
    const el = feedRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [size, c.id]);
  const submit = () => {
    const t = text.trim();
    if (!t || busy) return;
    setText("");
    onSend(t);
  };
  const Icon = AGENTS.reviewer.icon;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={feedRef}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {c.messages.length === 0 && (
          <div className="rounded-lg border border-ink-800 bg-ink-900 p-4 text-[12.5px] text-ink-300">
            The agent team hasn't run on this case yet. Their steps, reasoning and tool calls will show here as they work.
            {c.regime !== "KTD" && (
              <Button variant="primary" size="sm" className="mt-3" disabled={busy || c.files.length === 0} onClick={onRun}>
                <Play size={12} /> Run agents
              </Button>
            )}
          </div>
        )}
        {nav && c.declaration && !busy && (
          <div className="mb-4">
            <ReviewCard c={c} nav={nav} />
          </div>
        )}
        <div className="space-y-4">
          {c.messages.map((m) => {
            if (m.role === "run") {
              const run = c.runs.find((r) => r.id === m.run_id);
              return run ? <RunCard key={m.id} run={run} /> : null;
            }
            if (m.role === "user")
              return (
                <div key={m.id} className="fade-up flex justify-end">
                  <div className="max-w-[85%] rounded-lg bg-ink-750 px-3 py-2 text-[13px] whitespace-pre-wrap text-ink-100">{m.text}</div>
                </div>
              );
            return (
              <div key={m.id} className="fade-up flex gap-2.5">
                <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-50">
                  <Icon size={13} className="text-brand-400" />
                </div>
                <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-ink-200">{m.text ? <Markdown text={m.text} /> : <span className="shimmer">Thinking…</span>}</div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="shrink-0 border-t border-ink-800 bg-ink-900 p-3">
        <div className="rounded-lg border border-ink-800 bg-ink-900 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/15">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={2}
            placeholder={c.shipment ? 'Tell the agents what to change, e.g. "duty for item 2 is 10%"' : "Describe the shipment or ask a question"}
            className="block w-full resize-none bg-transparent px-3 pt-2 text-[13px] text-ink-100 placeholder:text-ink-500 outline-none"
          />
          <div className="flex items-center gap-1 px-2 pb-2">
            <button onClick={onPick} className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] text-ink-400 hover:bg-ink-750 hover:text-ink-100">
              <Paperclip size={13} /> Attach
            </button>
            {busy && (
              <Button size="sm" variant="ghost" onClick={onCancel}>
                <Square size={11} /> Stop
              </Button>
            )}
            <button
              onClick={submit}
              disabled={!text.trim() || busy}
              className="ml-auto flex size-7 items-center justify-center rounded-md bg-brand-500 text-white hover:bg-brand-600 disabled:bg-ink-750 disabled:text-ink-500"
              title="Send"
            >
              <ArrowUp size={15} />
            </button>
          </div>
        </div>
        <div className="mt-1.5 text-center text-[11px] text-ink-400">Drafts only. Sign in ed1.customs.uz with E-IMZO after checking every flagged value.</div>
      </div>
    </div>
  );
}
