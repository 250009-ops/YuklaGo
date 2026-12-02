// KTD / BDT: correction of an already registered declaration.
// Compares the corrected draft with the snapshot of the original and lists
// changed boxes and the payment difference per Box 47 code.

import type { Declaration, DiffEntry, PaymentsResult } from "../../shared/types";
import { round2 } from "./payments";
const fmtUzs = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const n2 = (v: number | null | undefined) => (v == null ? "" : v.toFixed(2));

const BOX_NAMES: Record<string, string> = {
  "31": "Description",
  "33": "HS code",
  "34": "Origin",
  "35": "Gross weight",
  "38": "Net weight",
  "41": "Supplementary units",
  "42": "Item price",
  "44": "Documents",
  "45": "Customs value",
  "46": "Statistical value",
  "47": "Payments",
};

export function diffDeclarations(before: Declaration, after: Declaration): DiffEntry[] {
  const out: DiffEntry[] = [];
  const keys = new Set([...Object.keys(before.boxes), ...Object.keys(after.boxes)]);
  for (const box of keys) {
    if (box === "7" || box === "54") continue; // reference / signature always differ
    const a = before.boxes[box] ?? "";
    const b = after.boxes[box] ?? "";
    if (a !== b) out.push({ box, item: null, label: `Box ${box}`, before: a, after: b });
  }
  const max = Math.max(before.items.length, after.items.length);
  for (let i = 0; i < max; i++) {
    const x = before.items[i];
    const y = after.items[i];
    const no = i + 1;
    if (!x || !y) {
      out.push({ box: "32", item: no, label: `Item ${no}`, before: x ? "present" : "—", after: y ? "added" : "removed" });
      continue;
    }
    const pairs: [string, string, string][] = [
      ["31", x.box31_description, y.box31_description],
      ["33", x.box33_hs_code, y.box33_hs_code],
      ["34", x.box34_origin, y.box34_origin],
      ["35", n2(x.box35_gross_kg), n2(y.box35_gross_kg)],
      ["38", n2(x.box38_net_kg), n2(y.box38_net_kg)],
      ["41", x.box41_supp_units ?? "", y.box41_supp_units ?? ""],
      ["42", n2(x.box42_price), n2(y.box42_price)],
      ["44", x.box44_documents.join("; "), y.box44_documents.join("; ")],
      ["45", n2(x.box45_customs_value_uzs), n2(y.box45_customs_value_uzs)],
      ["46", n2(x.box46_statistical_value_usd), n2(y.box46_statistical_value_usd)],
      [
        "47",
        x.box47.map((l) => `${l.code}: ${fmtUzs(l.amount_uzs)}`).join(" · "),
        y.box47.map((l) => `${l.code}: ${fmtUzs(l.amount_uzs)}`).join(" · "),
      ],
    ];
    for (const [box, a, b] of pairs) {
      if (a !== b) out.push({ box, item: no, label: `Item ${no} · Box ${box} ${BOX_NAMES[box] ?? ""}`.trim(), before: a, after: b });
    }
  }
  return out;
}

/** Payment difference per code (positive = additional payment, negative = refund/offset). Excludes the fee. */
export function paymentDifference(before: PaymentsResult, after: PaymentsResult): Record<string, number> {
  const sum = (p: PaymentsResult) => {
    const t: Record<string, number> = {};
    for (const it of p.items) for (const l of it.lines) t[l.code] = round2((t[l.code] ?? 0) + l.amount_uzs);
    return t;
  };
  const a = sum(before);
  const b = sum(after);
  const out: Record<string, number> = {};
  for (const code of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = round2((b[code] ?? 0) - (a[code] ?? 0));
    if (d !== 0) out[code] = d;
  }
  return out;
}
