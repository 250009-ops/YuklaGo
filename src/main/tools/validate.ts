import { BOX_LABELS } from "../../renderer/lib/model";
// validate_gtd: rule checks on the draft, modelled on Instruction #2773 and
// E-Contract logical rules. Deterministic, so the same draft always gives the
// same findings.

import type {
  ChecklistItem,
  Declaration,
  HsClassification,
  Issue,
  PaymentsResult,
  ShipmentData,
} from "../../shared/types";
import { COUNTRIES, CURRENCIES } from "../knowledge/reference";
import { splitIdn } from "./gtdxml";

let counter = 0;
const issue = (
  severity: Issue["severity"],
  box: string | null,
  message: string,
  fix: string | null = null,
  source: Issue["source"] = "validator",
): Issue => ({ id: `v${++counter}`, severity, box, message, fix, source });

export function validateDeclaration(
  d: Declaration,
  s: ShipmentData,
  cls: HsClassification[],
  p: PaymentsResult,
): Issue[] {
  counter = 0;
  const out: Issue[] = [];

  // Header boxes
  for (const box of ["2", "8", "14", "20", "22", "23", "25", "29"]) {
    if (!d.boxes[box]?.trim()) out.push(issue("error", box, `Box ${box}${BOX_LABELS[box] ? ` (${BOX_LABELS[box]})` : ""} is empty.`, "Fill it before signing."));
  }
  const isExport = d.regime === "EX10";
  const stirBox = isExport ? "2" : "8";
  if (!/STIR \d{9}/.test(d.boxes[stirBox] ?? "")) {
    out.push(issue("error", stirBox, `${isExport ? "Exporter" : "Importer"} STIR (9 digits) is missing or malformed.`, "Add the client's STIR in Clients or in the documents."));
  }
  const cur = p.currency;
  if (!CURRENCIES[cur]) out.push(issue("warning", "22", `Currency "${cur}" is not in the built-in ISO 4217 list.`));

  // Contract / E-Contract
  if (!s.contract.number) out.push(issue("error", "44", "No foreign trade contract found in the documents.", "Attach the contract."));
  if (!s.contract.idn) {
    out.push(
      issue(
        "error",
        "44",
        "No IDN (E-Contract identification number) found. Contracts must be registered in contract.customs.uz before clearance.",
        "Register the contract and specification at contract.customs.uz and enter the IDN.",
      ),
    );
  }
  if (s.contract.idn) {
    const parts = splitIdn(s.contract.idn);
    if (!parts) {
      out.push(issue("warning", "C", `IDN "${s.contract.idn}" is not a 26–27 digit number, so it can't be split into Box C.`, "Copy the IDN exactly as E-Contract shows it, digits only."));
    } else {
      if (parts.digits === 27) out.push(issue("warning", "C", "IDN has 27 digits but the spec allows 5 for the bank registration No. (P99T1), so the Box C fields total 26 digits.", "Check the IDN against E-Contract."));
      const cy = s.contract.date?.slice(2, 4);
      if (cy && cy !== parts.year) out.push(issue("warning", "C", `IDN year "${parts.year}" does not match the contract date ${s.contract.date} (Box 44, 301 КНТ).`, "Check the IDN and the contract date."));
      const stir = isExport ? s.seller.tax_id : s.buyer.tax_id;
      if (stir && /^\d{9}$/.test(stir) && stir !== parts.holderInn) out.push(issue("warning", "C", `IDN contract holder INN ${parts.holderInn} differs from the ${isExport ? "exporter" : "importer"} STIR ${stir}.`, "Check that the IDN belongs to this client's contract."));
    }
  }
  const invTotal = s.invoice.total_amount ?? s.items.reduce((a, i) => a + i.total_price, 0);
  if (s.contract.total_amount != null && s.contract.currency === s.invoice.currency && s.contract.total_amount < invTotal) {
    out.push(issue("error", "44", `Invoice total ${invTotal} exceeds contract amount ${s.contract.total_amount}.`, "Amend the contract/specification in E-Contract."));
  }
  if (s.contract.date && s.invoice.date && s.contract.date > s.invoice.date) {
    out.push(issue("warning", "44", `Invoice date ${s.invoice.date} is before the contract date ${s.contract.date}.`));
  }
  if (s.contract.valid_until && s.invoice.date && s.invoice.date > s.contract.valid_until) {
    out.push(issue("error", "44", `Contract expired on ${s.contract.valid_until}, before the invoice date.`));
  }

  // Items
  const sumItems = s.items.reduce((a, i) => a + i.total_price, 0);
  if (s.invoice.total_amount != null && Math.abs(sumItems - s.invoice.total_amount) > 0.01 * Math.max(1, s.invoice.total_amount) && Math.abs(sumItems - s.invoice.total_amount) > 1) {
    out.push(issue("warning", "42", `Sum of item prices (${sumItems.toFixed(2)}) differs from the invoice total (${s.invoice.total_amount}).`));
  }
  for (const it of d.items) {
    const n = it.box32_item_no;
    if (!/^\d{10}$/.test(it.box33_hs_code)) {
      out.push(issue("error", "33", `Item ${n}: HS code "${it.box33_hs_code || "empty"}" must have 10 digits.`, "Confirm the code on the Goods tab."));
    }
    if (!it.box34_origin) out.push(issue("error", "34", `Item ${n}: country of origin is missing.`));
    else if (!/^\d{3}$/.test(it.box34_origin) && !COUNTRIES[it.box34_origin]) {
      out.push(issue("warning", "34", `Item ${n}: origin "${it.box34_origin}" is not a recognised country code.`));
    }
    if (it.box35_gross_kg == null || it.box38_net_kg == null) {
      out.push(issue("warning", "35", `Item ${n}: gross or net weight is missing.`));
    } else if (it.box38_net_kg > it.box35_gross_kg) {
      out.push(issue("error", "38", `Item ${n}: net weight ${it.box38_net_kg} kg exceeds gross weight ${it.box35_gross_kg} kg.`));
    }
    if (it.box45_customs_value_uzs <= 0) out.push(issue("error", "45", `Item ${n}: customs value is zero.`));
  }
  for (const c of cls) {
    if (c.confidence < 0.7) {
      out.push(issue("warning", "33", `Item ${c.line_no}: HS code ${c.hs_code} has low confidence (${Math.round(c.confidence * 100)}%).`, "Check the alternatives on the Goods tab.", "agent"));
    }
  }

  // Weights totals
  const gross = s.items.reduce((a, i) => a + (i.gross_weight_kg ?? 0), 0);
  if (s.totals.gross_weight_kg && Math.abs(gross - s.totals.gross_weight_kg) > 0.5) {
    out.push(issue("warning", "35", `Item gross weights (${gross.toFixed(2)} kg) don't add up to the packing list total (${s.totals.gross_weight_kg} kg).`));
  }

  // Payments
  for (const ip of p.items) {
    for (const l of ip.lines) {
      if (!l.verified) {
        out.push(issue("warning", "47", `Item ${ip.line_no}: ${l.name.toLowerCase()} rate ${l.rate_label} is an AI estimate.`, "Confirm the rate (atb.uz / customs.uz) on the Payments tab.", "agent"));
      }
    }
  }
  if (!p.fee.verified) {
    out.push(issue("warning", "47", `Clearance fee: ${p.fee.rate_label}. Not checked against the PKM No. 55 bands.`, "Load the USD rate or switch the fee rule back to the PKM 55 table in Settings."));
  }
  if (isExport && !s.documents.some((x) => x.doc_type === "certificate_of_origin")) {
    out.push(issue("info", "44", "No certificate of origin attached. CIS buyers usually need an ST-1 to get preferential duty at destination."));
  }
  for (const note of p.notes) {
    if (/understated|could not|not converted/i.test(note)) out.push(issue("warning", "45", note));
  }
  for (const disc of s.discrepancies) out.push(issue(disc.severity, null, disc.message, null, "documents"));
  return out;
}

export function buildChecklist(s: ShipmentData, cls: HsClassification[], regime: "IM40" | "EX10" = "IM40"): ChecklistItem[] {
  if (regime === "EX10") return exportChecklist(s, cls);
  const has = (...types: string[]) => s.documents.some((d) => types.includes(d.doc_type));
  const list: ChecklistItem[] = [
    { id: "contract", label: "Foreign trade contract", status: has("contract") ? "done" : "missing", detail: s.contract.number ? `No. ${s.contract.number}${s.contract.date ? `, ${s.contract.date}` : ""}` : null },
    { id: "idn", label: "Contract registered in E-Contract (IDN)", status: s.contract.idn ? "done" : "todo", detail: s.contract.idn ?? "Register at contract.customs.uz and get the IDN" },
    { id: "spec", label: "Specification added in E-Contract (sum ≥ invoice)", status: "check", detail: "Confirm in contract.customs.uz" },
    { id: "invoice", label: "Commercial invoice", status: has("invoice") ? "done" : "missing", detail: s.invoice.number ? `No. ${s.invoice.number}` : null },
    { id: "packing", label: "Packing list", status: has("packing_list", "specification") ? "done" : "missing", detail: null },
    { id: "transport", label: "Transport document (CMR / waybill / B/L / AWB)", status: has("cmr", "bill_of_lading", "awb") ? "done" : "missing", detail: s.transport.vehicle_ids },
    { id: "origin", label: "Certificate of origin (for preferential duty)", status: has("certificate_of_origin") ? "done" : "check", detail: "Needed only to claim a preferential rate" },
  ];
  const nonTariff = new Set(cls.flatMap((c) => c.non_tariff));
  for (const nt of nonTariff) {
    list.push({ id: `nt-${nt}`, label: nt, status: "check", detail: "Apply or verify via singlewindow.uz" });
  }
  list.push({ id: "sign", label: "Review draft and sign with E-IMZO in ed1.customs.uz", status: "todo", detail: "Done by the declarant" });
  return list;
}

function exportChecklist(s: ShipmentData, cls: HsClassification[]): ChecklistItem[] {
  const has = (...types: string[]) => s.documents.some((d) => types.includes(d.doc_type));
  const list: ChecklistItem[] = [
    { id: "contract", label: "Export contract", status: has("contract") ? "done" : "missing", detail: s.contract.number ? `No. ${s.contract.number}` : null },
    { id: "idn", label: "Export contract registered in E-Contract (IDN)", status: s.contract.idn ? "done" : "todo", detail: s.contract.idn ?? "Register at contract.customs.uz" },
    { id: "invoice", label: "Commercial invoice", status: has("invoice") ? "done" : "missing", detail: s.invoice.number ? `No. ${s.invoice.number}` : null },
    { id: "packing", label: "Packing list", status: has("packing_list", "specification") ? "done" : "missing", detail: null },
    { id: "transport", label: "Transport document (CMR / waybill / B/L / AWB)", status: has("cmr", "bill_of_lading", "awb") ? "done" : "check", detail: s.transport.vehicle_ids },
    { id: "origin", label: "Certificate of origin (ST-1 for CIS buyers, Form A etc.)", status: has("certificate_of_origin") ? "done" : "check", detail: "Issued by the Chamber of Commerce" },
    { id: "cargo", label: "Consider cargo.customs.uz (Export in 3 steps)", status: "check", detail: "Simplified electronic export declaration" },
  ];
  for (const nt of new Set(cls.flatMap((c) => c.non_tariff))) list.push({ id: `nt-${nt}`, label: nt, status: "check", detail: "Verify via singlewindow.uz" });
  list.push({ id: "sign", label: "Review draft and sign with E-IMZO in ed1.customs.uz", status: "todo", detail: "Done by the declarant" });
  return list;
}
