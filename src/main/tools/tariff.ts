// Local TN VED tariff table. The declarant imports it from CSV (one row per
// code or code prefix); the payments engine uses it before any AI estimate.
//
// CSV columns (header row required, ; or , separated):
//   tn_ved_code (or hs_code);duty_rate_pct;specific_amount;specific_currency;specific_per;excise_rate;export_duty_pct;effective_date;note

import type { TariffEntry } from "../../shared/types";

export const TARIFF_TEMPLATE =
  "tn_ved_code;duty_rate_pct;specific_amount;specific_currency;specific_per;excise_rate;export_duty_pct;effective_date;note\n" +
  "8516710000;;;;;;;;example row: fill duty_rate_pct from the official tariff\n";

/** Longest-prefix match: a 10-digit row beats a 4-digit heading row. */
export function lookupTariff(table: TariffEntry[], hs: string): { entry: TariffEntry } | null {
  const code = (hs || "").replace(/\D/g, "");
  if (!code) return null;
  let best: TariffEntry | null = null;
  for (const e of table) {
    if (code.startsWith(e.code) && (!best || e.code.length > best.code.length)) best = e;
  }
  return best ? { entry: best } : null;
}

const num = (v: string | undefined): number | null => {
  if (v == null) return null;
  const t = v.trim().replace(/\s/g, "").replace(",", ".").replace(/%$/, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

export function parseTariffCsv(text: string): { entries: TariffEntry[]; errors: string[] } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return { entries: [], errors: ["The file is empty."] };
  const sep = lines[0].includes(";") ? ";" : ",";
  const ALIASES: Record<string, string> = {
    tn_ved_code: "hs_code", tnved: "hs_code", code: "hs_code",
    duty_rate_pct: "duty_pct", duty: "duty_pct",
    excise_rate: "excise_pct", excise_rate_pct: "excise_pct",
    export_duty_rate_pct: "export_duty_pct",
  };
  const header = lines[0].split(sep).map((h) => {
    const k = h.trim().toLowerCase().replace(/^"|"$/g, "");
    return ALIASES[k] ?? k;
  });
  const col = (name: string) => header.indexOf(name);
  if (col("hs_code") < 0) return { entries: [], errors: ['Header row must contain "hs_code" (or "tn_ved_code").'] };
  const entries: TariffEntry[] = [];
  const errors: string[] = [];
  lines.slice(1).forEach((line, i) => {
    const cells = line.split(sep);
    const get = (name: string) => (col(name) >= 0 ? cells[col(name)] : undefined);
    const code = (get("hs_code") ?? "").replace(/^"|"$/g, "").replace(/\D/g, "");
    if (code.length < 4 || code.length > 10) {
      errors.push(`Row ${i + 2}: hs_code "${get("hs_code") ?? ""}" must have 4–10 digits.`);
      return;
    }
    const specAmount = num(get("specific_amount"));
    entries.push({
      code,
      duty_pct: num(get("duty_pct")),
      specific:
        specAmount != null
          ? { amount: specAmount, currency: (get("specific_currency") || "USD").trim().toUpperCase(), per: (get("specific_per") || "kg").trim() }
          : null,
      excise_pct: num(get("excise_pct")),
      export_duty_pct: num(get("export_duty_pct")),
      note: [(get("note") ?? "").trim(), get("effective_date")?.trim() ? `effective ${get("effective_date")!.trim()}` : ""].filter(Boolean).join(" · "),
    });
  });
  return { entries, errors };
}
