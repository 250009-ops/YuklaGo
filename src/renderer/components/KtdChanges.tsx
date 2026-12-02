import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Case, CaseOverrides, Declaration, PaymentsResult } from "../../shared/types";
import { fmt } from "../lib/api";
import { BOX_LABELS } from "../lib/model";
import { CommitInput, Field, Toggle, cx, inputCls } from "./ui";
import { KTD_CHANGE_CODES, KTD_PAYMENT_EFFECT_CODES } from "../../main/knowledge/reference";

type Row = { box: string; item: number | null; label: string; before: string; after: string };

const n2 = (v: number | null | undefined) => (v == null ? "" : fmt(v));
function itemRows(d: Declaration) {
  const out: Record<string, { label: string; v: string; box: string; item: number }> = {};
  for (const it of d.items) {
    const i = it.box32_item_no;
    const add = (box: string, label: string, v: string) => (out[`${i}.${box}`] = { box, item: i, label, v });
    add("31", "Description", it.box31_description);
    add("33", "HS code", it.box33_hs_code);
    add("34", "Origin", it.box34_origin);
    add("35", "Gross weight, kg", n2(it.box35_gross_kg));
    add("38", "Net weight, kg", n2(it.box38_net_kg));
    add("41", "Supplementary units", it.box41_supp_units ?? "");
    add("42", "Item price", n2(it.box42_price));
    add("45", "Customs value, UZS", n2(it.box45_customs_value_uzs));
    add("46", "Statistical value, USD", n2(it.box46_statistical_value_usd));
  }
  return out;
}
const itemTotals = (p: PaymentsResult) => Object.fromEntries(p.items.map((i) => [i.line_no, i.total_uzs]));
function codeTotals(p: PaymentsResult) {
  const t: Record<string, number> = {};
  for (const it of p.items) for (const l of it.lines) t[l.code] = (t[l.code] ?? 0) + l.amount_uzs;
  return t;
}

export function KtdChanges({ c, setO }: { c: Case; setO: (p: Partial<CaseOverrides>) => void }) {
  const [changedOnly, setChangedOnly] = useState(true);
  const orig = c.original;
  const rows: Row[] = useMemo(() => {
    if (!orig || !c.declaration) return [];
    if (changedOnly) return c.diff.map((d) => ({ box: d.box, item: d.item, label: d.label, before: d.before, after: d.after }));
    const out: Row[] = [];
    const a = orig.declaration.boxes;
    const b = c.declaration.boxes;
    for (const n of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort((x, y) => Number(x) - Number(y) || x.localeCompare(y)))
      out.push({ box: n, item: null, label: BOX_LABELS[n] ?? `Box ${n}`, before: a[n] ?? "", after: b[n] ?? "" });
    const ia = itemRows(orig.declaration);
    const ib = itemRows(c.declaration);
    for (const k of [...new Set([...Object.keys(ia), ...Object.keys(ib)])]) {
      const r = ib[k] ?? ia[k];
      out.push({ box: r.box, item: r.item, label: r.label, before: ia[k]?.v ?? "", after: ib[k]?.v ?? "" });
    }
    return out;
  }, [c.diff, c.declaration, orig, changedOnly]);

  if (!orig || !c.payments) return <div className="text-[12px] text-ink-400">No original declaration snapshot.</div>;

  const ta = codeTotals(orig.payments);
  const tb = codeTotals(c.payments);
  const codes = [...new Set([...Object.keys(ta), ...Object.keys(tb)])].sort();
  const itemsDelta = codes.reduce((s, k) => s + ((tb[k] ?? 0) - (ta[k] ?? 0)), 0);
  const fee = c.payments.fee;
  const originalPayable = orig.payments.grand_total_uzs;
  const correctedPayable = originalPayable + itemsDelta;
  const net = itemsDelta + fee.amount_uzs;
  const ia = itemTotals(orig.payments);
  const ib = itemTotals(c.payments);
  const impact = (r: Row) => {
    if (r.item == null) return null;
    const d = (ib[r.item] ?? 0) - (ia[r.item] ?? 0);
    return Math.abs(d) < 0.005 ? null : d;
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 rounded-lg border border-ink-800 bg-ink-900 p-4">
        <Field label="Original GTD registration No.">
          <CommitInput value={c.overrides.original_gtd_number ?? null} placeholder="post / date / number" className="font-mono" onCommit={(v) => setO({ original_gtd_number: v })} />
        </Field>
        <Field label="Reason for correction">
          <CommitInput value={c.overrides.ktd_reason ?? null} placeholder="e.g. net weight corrected after weighing" onCommit={(v) => setO({ ktd_reason: v })} />
        </Field>
        <Field label="Box 10 · Basis of the change (P230T1)" hint="Regulation 3220, item 85.3">
          <select className={inputCls} value={c.overrides.ktd_change_code ?? ""} onChange={(e) => setO({ ktd_change_code: e.target.value || null })}>
            <option value="">Choose…</option>
            {Object.entries(KTD_CHANGE_CODES).map(([k, v]) => (
              <option key={k} value={k}>
                {k} · {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Box 10 · Effect on payments (P231T1)" hint="Regulation 3220, item 85.3">
          <select className={inputCls} value={c.overrides.ktd_payment_effect_code ?? ""} onChange={(e) => setO({ ktd_payment_effect_code: e.target.value || null })}>
            <option value="">Choose…</option>
            {Object.entries(KTD_PAYMENT_EFFECT_CODES).map(([k, v]) => (
              <option key={k} value={k}>
                {k} · {v}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid grid-cols-3 divide-x divide-ink-800 rounded-lg border border-ink-800 bg-ink-900">
        <Cell label="Original GTD payable" value={originalPayable} tone="muted" />
        <Cell label="Corrected KTD payable" value={correctedPayable} tone="strong" />
        <div className="px-4 py-2.5">
          <div className="text-[11.5px] text-ink-400">Net difference</div>
          <div className={cx("mt-0.5 font-mono text-[14px] font-semibold whitespace-nowrap tnum", itemsDelta > 0.005 ? "text-amber-700" : itemsDelta < -0.005 ? "text-emerald-700" : "text-ink-300")}>
            {itemsDelta > 0 ? "+" : itemsDelta < 0 ? "−" : ""}
            {fmt(Math.abs(itemsDelta))} <span className="text-[11px] font-normal text-ink-400">UZS</span>
          </div>
          <div className="text-[11px] text-ink-400 tnum">
            + code {fee.code} KTD fee {fmt(fee.amount_uzs)} ({fee.rate_label}) = <b className="font-mono text-ink-200">{fmt(net)}</b> to pay
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
        <div className="flex h-9 items-center gap-2 border-b border-ink-800 px-3">
          <span className="text-[12.5px] font-medium text-ink-200">Box differences</span>
          <span className="font-mono text-[11px] text-ink-400">{c.diff.length} changed</span>
          <label className="ml-auto flex items-center gap-2 text-[12px] text-ink-300">
            Show changed boxes only <Toggle checked={changedOnly} onChange={setChangedOnly} />
          </label>
        </div>
        <table className="w-full table-fixed text-[12.5px]">
          <thead className="bg-ink-750 text-[11.5px] text-ink-400">
            <tr className="h-8 text-left">
              <th className="w-20 px-3 font-medium">Box</th>
              <th className="w-36 px-2 font-medium">Field</th>
              <th className="px-2 font-medium">Original GTD</th>
              <th className="w-6" />
              <th className="px-2 font-medium">Corrected KTD</th>
              <th className="w-28 px-3 text-right font-medium">Impact, UZS</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-[12px] text-ink-400">
                  No changes yet. Edit values in the form below, or tell the agents what to correct.
                </td>
              </tr>
            )}
            {rows.map((r, i) => {
              const changed = r.before !== r.after;
              const imp = impact(r);
              return (
                <tr key={i} className={cx("border-t border-ink-800 align-top", !changed && "text-ink-400")}>
                  <td className="px-3 py-2 font-mono text-[12px]">
                    [{r.box}]{r.item != null && <span className="text-ink-400"> · {String(r.item).padStart(2, "0")}</span>}
                  </td>
                  <td className="truncate px-2 py-2">{r.label.replace(/^Item \d+ · Box \d+ /, "")}</td>
                  <td className={cx("px-2 py-2 break-words", changed && "bg-rose-50/70 text-rose-800 line-through decoration-rose-300")}>{r.before || "—"}</td>
                  <td className="py-2 text-ink-500">{changed && <ArrowRight size={12} className="mt-0.5" />}</td>
                  <td className={cx("px-2 py-2 break-words", changed && "bg-emerald-50/70 text-emerald-900")}>{r.after || "—"}</td>
                  <td className={cx("px-3 py-2 text-right font-mono text-[12px] tnum", imp == null ? "text-ink-500" : imp > 0 ? "text-amber-700" : "text-emerald-700")}>
                    {imp == null ? "—" : `${imp > 0 ? "+" : "−"}${fmt(Math.abs(imp))}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
        <div className="flex h-9 items-center border-b border-ink-800 px-3 text-[12.5px] font-medium text-ink-200">Payment recalculation by Box 47 code</div>
        <table className="w-full table-fixed text-[12.5px]">
          <thead className="bg-ink-750 text-[11.5px] text-ink-400">
            <tr className="h-8">
              <th className="w-16 px-3 text-left font-medium">Code</th>
              <th className="px-2 text-left font-medium">Payment</th>
              <th className="w-36 px-2 text-right font-medium">Before</th>
              <th className="w-36 px-2 text-right font-medium">After</th>
              <th className="w-32 px-3 text-right font-medium">Δ</th>
            </tr>
          </thead>
          <tbody className="font-mono text-[12px] tnum">
            {codes.map((code) => {
              const d = (tb[code] ?? 0) - (ta[code] ?? 0);
              const name = [...c.payments!.items.flatMap((i) => i.lines), ...orig.payments.items.flatMap((i) => i.lines)].find((l) => l.code === code)?.name;
              return (
                <tr key={code} className="h-9 border-t border-ink-800">
                  <td className="px-3 text-ink-100">{code}</td>
                  <td className="truncate px-2 font-sans text-[12.5px] text-ink-200">{name}</td>
                  <td className="px-2 text-right text-ink-300">{fmt(ta[code] ?? 0)}</td>
                  <td className="px-2 text-right text-ink-100">{fmt(tb[code] ?? 0)}</td>
                  <td className={cx("px-3 text-right", d > 0.005 ? "text-amber-700" : d < -0.005 ? "text-emerald-700" : "text-ink-400")}>
                    {d > 0.005 ? "+" : d < -0.005 ? "−" : ""}
                    {fmt(Math.abs(d))}
                  </td>
                </tr>
              );
            })}
            <tr className="h-9 border-t border-ink-800 bg-ink-850">
              <td className="px-3 text-ink-100">{fee.code}</td>
              <td className="truncate px-2 font-sans text-[12.5px] text-ink-200">{fee.name}</td>
              <td className="px-2 text-right text-ink-400">—</td>
              <td className="px-2 text-right text-ink-100">{fmt(fee.amount_uzs)}</td>
              <td className="px-3 text-right text-amber-700">+{fmt(fee.amount_uzs)}</td>
            </tr>
          </tbody>
        </table>
        <div className="border-t border-ink-800 px-3 py-2 text-[11.5px] text-ink-400">Positive Δ is an additional payment; negative is a refund or offset of overpaid amounts.</div>
      </div>
    </div>
  );
}

function Cell({ label, value, tone }: { label: string; value: number; tone: "muted" | "strong" }) {
  return (
    <div className="px-4 py-2.5">
      <div className="text-[11.5px] text-ink-400">{label}</div>
      <div className={cx("mt-0.5 font-mono text-[14px] font-semibold whitespace-nowrap tnum", tone === "muted" ? "text-ink-300" : "text-ink-100")}>{fmt(value)} <span className="text-[11px] font-normal text-ink-400">UZS</span></div>
    </div>
  );
}
