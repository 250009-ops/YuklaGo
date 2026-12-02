// The draft review as a 3-tier card: status + payments, clickable "Must fix" rows, and a collapsed
// "Double-check" drawer. Built from the case data, so it is always in step with the form.
import { useState } from "react";
import { ChevronRight, CircleAlert, CircleCheck, FilePlus2, Settings2, SquareArrowOutUpRight } from "lucide-react";
import type { Case, Issue } from "../../shared/types";
import { BOX_LABELS } from "../lib/model";
import { Badge, cx } from "./ui";

const PAY_LABEL: Record<string, string> = { "10": "Fee", "11": "Fee", "12": "Fee", "20": "Duty", "27": "Excise", "29": "VAT", "79": "Recycling" };
const BROKER_BOXES = new Set(["14", "54"]);

const short = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : Math.abs(n) >= 1e3 ? `${(n / 1e3).toFixed(0)}k` : n.toFixed(0));
const firstSentence = (t: string, max = 140) => {
  // Sentence end = ". " before a capital letter, but not after abbreviations like "No." or "Art.".
  const s = t.split(/(?<!\b(?:No|Art|art|Nr|p|pp)\.)(?<=[.!?])\s+(?=[A-ZА-ЯЎҚҒҲ])/)[0] ?? t;
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
};

/** Merge "Item 1: X", "Item 2: X" into "Items 1, 2: X", drop duplicates and reassuring lines. */
function groupItems(lines: string[]) {
  const groups = new Map<string, number[]>();
  const order: string[] = [];
  for (const raw of lines) {
    // Plain words for brokers: no field names or "null" from older drafts.
    const t = raw.trim().replace(/\b[a-z]+(?:_[a-z0-9]+)+ is null for all lines,?\s*(and )?/gi, "").replace(/\bis (left )?null\b/gi, "is empty").replace(/^./, (ch) => ch.toUpperCase());
    if (!t || /cross-checks? pass|^all .* match|is within the contract/i.test(t)) continue;
    const m = t.match(/^Item (\d+)[:,]?\s+(.*)$/i);
    const key = m ? m[2].replace(/item \d+/gi, "item").trim() : t;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    if (m) groups.get(key)!.push(Number(m[1]));
  }
  return order.map((k) => {
    const items = [...new Set(groups.get(k)!)].sort((a, b) => a - b);
    return items.length === 0 ? k : `${items.length === 1 ? "Item" : "Items"} ${items.join(", ")}: ${k}`;
  });
}

export interface ReviewNav {
  goBox: (box: string) => void;
  goSection: (sec: string) => void;
  openSettings: (section: string) => void;
  addDoc: () => void;
}

export function ReviewCard({ c, nav }: { c: Case; nav: ReviewNav }) {
  const [open, setOpen] = useState(false);
  const d = c.declaration;
  if (!d) return null;
  const errors = c.issues.filter((i) => i.severity === "error");
  const warnings = c.issues.filter((i) => i.severity !== "error");
  const xmlMissing = c.xml_check?.missing?.length ?? 0;
  const double = groupItems([...warnings.map((w) => firstSentence(w.message.replace(/^Box \d+:\s*/, ""))), ...d.flags.map((f) => firstSentence(f))]);
  const ready = errors.length === 0 && xmlMissing === 0;
  const p = c.payments;
  const byLabel: Record<string, number> = {};
  if (p) for (const [code, amt] of Object.entries(p.totals)) byLabel[PAY_LABEL[code] ?? code] = (byLabel[PAY_LABEL[code] ?? code] ?? 0) + amt;
  const unverified = p ? p.items.some((it) => it.lines?.some((l) => !l.verified)) : false;

  const action = (i: Issue) => {
    if (i.box && BROKER_BOXES.has(i.box)) return { label: "Open Settings", icon: <Settings2 size={12} />, go: () => nav.openSettings("broker") };
    if (i.box === "44") return { label: "Add doc", icon: <FilePlus2 size={12} />, go: nav.addDoc };
    if (i.box) return { label: "Go to box", icon: <ChevronRight size={12} />, go: () => nav.goBox(i.box!) };
    return { label: "Show", icon: <ChevronRight size={12} />, go: () => nav.goSection("issues") };
  };

  return (
    <div className="rounded-lg border border-ink-800 bg-ink-900 text-[12.5px]">
      {/* Level 1: status + payments */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-ink-800 px-3 py-2.5">
        {ready ? (
          <Badge tone="green">
            <CircleCheck size={11} /> Ready for ED1
          </Badge>
        ) : (
          <Badge tone="red">
            <CircleAlert size={11} /> Not ready to sign
          </Badge>
        )}
        {p && (
          <span className="font-mono text-[11.5px] text-ink-300 tnum" data-no-i18n>
            {Object.entries(byLabel)
              .map(([k, v]) => `${k} ${short(v)}`)
              .join(" · ")}{" "}
            · <span className="font-semibold text-ink-100">Total {short(p.grand_total_uzs)} UZS</span>
          </span>
        )}
        {unverified && <Badge tone="amber">rates partly AI estimates</Badge>}
      </div>

      {/* Level 2: must fix */}
      {(errors.length > 0 || xmlMissing > 0) && (
        <div className="px-3 py-2">
          <div className="mb-1 text-[11px] font-semibold tracking-wide text-ink-400 uppercase">Must fix</div>
          {errors.map((i) => {
            const a = action(i);
            return (
              <div key={i.id} className="group flex items-start gap-2 rounded px-1 py-1 hover:bg-ink-750">
                <span className="mt-[5px] size-1.5 shrink-0 rounded-full bg-rose-500" />
                <span className="min-w-0 flex-1 text-ink-200">
                  {(() => {
                    const rest = firstSentence(i.message.replace(/^Box \d+( \([^)]*\))?:?\s*/, ""));
                    const empty = /^is empty\.?$/i.test(rest);
                    return (
                      <>
                        {i.box && (
                          <span className="font-medium text-ink-100">
                            Box {i.box}
                            {BOX_LABELS[i.box] ? ` (${BOX_LABELS[i.box]})` : ""}
                            {empty ? "" : ": "}
                          </span>
                        )}
                        <span data-no-i18n>{empty ? " is empty" : rest}</span>
                      </>
                    );
                  })()}
                </span>
                <button onClick={a.go} className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-brand-500 hover:bg-brand-50">
                  {a.label} {a.icon}
                </button>
              </div>
            );
          })}
          {xmlMissing > 0 && (
            <div className="flex items-start gap-2 rounded px-1 py-1 hover:bg-ink-750">
              <span className="mt-[5px] size-1.5 shrink-0 rounded-full bg-rose-500" />
              <span className="min-w-0 flex-1 text-ink-200">
                <span className="font-medium text-ink-100">XML: </span>
                {xmlMissing} required fields are empty
              </span>
              <button onClick={() => nav.goSection("xml")} className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-brand-500 hover:bg-brand-50">
                Show fields <SquareArrowOutUpRight size={11} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Level 3: double-check */}
      {double.length > 0 && (
        <div className={cx("border-t border-ink-800 px-3 py-2", !(errors.length || xmlMissing) && "border-t-0")}>
          <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-1.5 text-[11px] font-semibold tracking-wide text-ink-400 uppercase hover:text-ink-200">
            <ChevronRight size={12} className={cx("transition-transform", open && "rotate-90")} />
            Double-check <span className="font-mono">({double.length})</span>
          </button>
          {open && (
            <div className="mt-1.5 space-y-1 pl-4 text-[12px] text-ink-300" data-no-i18n>
              {double.map((t, i) => (
                <div key={i} className="flex gap-2">
                  <span className="mt-[6px] size-1 shrink-0 rounded-full bg-amber-400" />
                  <span>{t}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
