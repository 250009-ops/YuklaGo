// View-model helpers shared by the cases table, workbench, navigator and bottom bar.
import type { Case, DocType, PaymentLine } from "../../shared/types";
import type { Provenance } from "../components/ui";

export const BOX_LABELS: Record<string, string> = {
  "1": "Declaration type",
  "2": "Sender / exporter",
  "3": "Forms",
  "5": "Total items",
  "6": "Total packages",
  "7": "Reference number",
  "8": "Recipient / importer",
  "9": "Financial responsibility",
  "11": "Trading country",
  "12": "Total customs value, UZS",
  "14": "Declarant / customs broker",
  "15": "Country of dispatch",
  "17": "Country of destination",
  "18": "Vehicle at departure",
  "20": "Delivery terms",
  "21": "Vehicle at border",
  "22": "Currency and total invoiced",
  "23": "Exchange rate",
  "24": "Nature of transaction",
  "25": "Transport mode at border",
  "26": "Inland transport mode",
  "29": "Customs post of entry",
  "30": "Location of goods",
  "54": "Place, date, declarant",
};

export const SECTIONS = [
  { id: "parties", label: "Header & parties", boxes: ["1", "3", "5", "6", "7", "2", "8", "9", "14", "54"] },
  { id: "transport", label: "Transport & delivery", boxes: ["11", "15", "17", "18", "21", "25", "26", "20", "22", "23", "24", "12", "29", "30"] },
] as const;

/** Header boxes produced by deterministic code or settings, not by the AI. */
const DETERMINISTIC = new Set(["1", "3", "5", "7", "12", "14", "22", "23", "54"]);

export interface FieldInfo {
  key: string; // b8, i1.33, i1.duty, p.10
  box: string;
  label: string;
  section: "parties" | "transport" | "items" | "payments";
  item?: number;
  prov: Provenance;
  message?: string;
}

export function headerProv(c: Case, n: string): { prov: Provenance; message?: string } {
  const err = c.issues.find((i) => i.severity === "error" && i.box === n);
  if (err) return { prov: "error", message: err.message };
  if (c.overrides.confirmed?.[`b${n}`] || c.overrides.box_values?.[n] != null) return { prov: "confirmed" };
  if (DETERMINISTIC.has(n)) return { prov: "verified" };
  return { prov: "ai" };
}

export function itemProv(c: Case, line: number, field: "31" | "33" | "34" | "35" | "38" | "42" | "45" | "duty" | "excise"): { prov: Provenance; message?: string } {
  const box = field === "duty" || field === "excise" ? "47" : field;
  const err = c.issues.find((i) => i.severity === "error" && i.box === box && (i.message.includes(`item ${line}`) || i.message.includes(`Item ${line}`) || !/item \d/i.test(i.message)));
  if (err && field !== "duty" && field !== "excise") return { prov: "error", message: err.message };
  const o = c.overrides;
  if (o.confirmed?.[`i${line}.${field}`]) return { prov: "confirmed" };
  if (field === "33" && o.hs_codes?.[line] != null) return { prov: "confirmed" };
  if (field === "duty" || field === "excise") {
    if ((field === "duty" ? o.duty_rates : o.excise_rates)?.[line] != null) return { prov: "confirmed" };
    const code = field === "duty" ? (c.base_regime === "EX10" ? "25" : "20") : "27";
    const l = c.payments?.items.find((x) => x.line_no === line)?.lines.find((x) => x.code === code);
    if (!l) return { prov: c.payments ? "verified" : "ai" };
    return { prov: l.verified ? "verified" : "ai" };
  }
  if (field === "45") return { prov: "verified" };
  return { prov: "ai" };
}

export function fields(c: Case): FieldInfo[] {
  const d = c.declaration;
  if (!d) return [];
  const out: FieldInfo[] = [];
  for (const s of SECTIONS)
    for (const n of s.boxes) {
      if (!(n in d.boxes)) continue;
      out.push({ key: `b${n}`, box: n, label: BOX_LABELS[n] ?? `Box ${n}`, section: s.id, ...headerProv(c, n) });
    }
  for (const it of d.items) {
    const ln = it.box32_item_no;
    for (const f of ["31", "33", "34", "35", "38", "42", "45", "duty"] as const) {
      out.push({ key: `i${ln}.${f}`, box: f === "duty" ? "47" : f, label: f === "duty" ? "Duty rate" : `Box ${f}`, section: "items", item: ln, ...itemProv(c, ln, f) });
    }
  }
  return out;
}

/** Boxes where a wrong value costs money or brings a penalty: HS code, values, rates, payments, contract IDN. */
export const CRITICAL_BOXES = new Set(["C", "12", "20", "22", "33", "42", "45", "46", "47"]);
export const isCriticalKey = (key: string) => {
  const m = key.match(/^(?:b|i\d+\.)(.+)$/);
  const f = m ? m[1] : key;
  return f === "duty" || f === "excise" || CRITICAL_BOXES.has(f);
};

export function counts(c: Case) {
  const f = fields(c);
  const errors = c.issues.filter((i) => i.severity === "error").length;
  return {
    errors,
    warnings: c.issues.filter((i) => i.severity === "warning").length,
    ai: f.filter((x) => x.prov === "ai").length,
    critical: f.filter((x) => x.prov === "ai" && isCriticalKey(x.key)).length,
    minor: f.filter((x) => x.prov === "ai" && !isCriticalKey(x.key)).length,
    verified: f.filter((x) => x.prov === "verified" || x.prov === "confirmed").length,
    total: f.length,
    fields: f,
  };
}

export function customsValue(c: Case): number | null {
  return c.payments ? c.payments.items.reduce((a, i) => a + i.customs_value_uzs, 0) : null;
}

export function allLines(c: Case): PaymentLine[] {
  if (!c.payments) return [];
  return [...c.payments.items.flatMap((i) => i.lines), c.payments.fee, ...(c.payments.extra_fees ?? [])];
}

export function sourceLabel(l: PaymentLine): string {
  const s = l.source ?? "";
  if (/PKM|Resolution No\. 55/.test(s)) return "PKM 55";
  if (s.startsWith("tariff table")) return "Tariff CSV";
  if (s === "declarant") return "Broker";
  if (s.startsWith("Settings")) return "Settings";
  if (/vat|tax code/i.test(s)) return "Tax Code";
  if (l.verified) return s ? s.slice(0, 18) : "Rule";
  return "AI est.";
}

/** Which source documents back a given box (for the side-by-side viewer). */
export function docsForBox(box: string): DocType[] {
  if (["35", "38", "6", "31"].includes(box)) return ["packing_list", "invoice", "specification"];
  if (["18", "21", "25", "26", "30", "15"].includes(box)) return ["cmr", "awb", "bill_of_lading", "invoice"];
  if (["44", "idn"].includes(box)) return ["contract", "specification", "invoice"];
  if (box === "34") return ["certificate_of_origin", "invoice"];
  return ["invoice", "contract", "specification"];
}

export const STATUS: Record<Case["status"], { label: string; tone: "neutral" | "blue" | "amber" | "green" | "red" }> = {
  new: { label: "Draft", tone: "neutral" },
  processing: { label: "Agents working", tone: "blue" },
  needs_review: { label: "Needs review", tone: "amber" },
  ready: { label: "Ready to export", tone: "green" },
  error: { label: "Error", tone: "red" },
};

export const regimeName = (c: Case) => (c.base_regime === "EX10" ? "EX-10" : "IM-40");
export const caseRef = (c: Case) => `YLG-${c.id.slice(0, 8).toUpperCase()}`;
