// Assembles the IM-40 draft (BYuD / GTD) from extracted data, HS codes,
// payments and the drafting agent's wording. Deterministic.

import type {
  BrokerProfile,
  BaseRegime,
  CaseOverrides,
  Client,
  Declaration,
  DeclarationItem,
  DrafterOutput,
  HsClassification,
  PaymentsResult,
  ShipmentData,
} from "../../shared/types";
import {
  COUNTRIES,
  DEFAULT_TRANSACTION_NATURE,
  EX10_PROCEDURE,
  IM40_PROCEDURE,
  TRANSPORT_CODES,
} from "../knowledge/reference";
import { round2 } from "./payments";

export interface BuildInput {
  shipment: ShipmentData;
  classification: HsClassification[];
  payments: PaymentsResult;
  drafter: DrafterOutput | null;
  overrides: CaseOverrides;
  broker: BrokerProfile;
  client: Client | null;
  defaultPost: string;
  reference: string;
  regime?: BaseRegime;
}

const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const party = (name: string | null, address: string | null, extra?: string | null) =>
  [name, address, extra].filter(Boolean).join(", ");

export function buildDeclaration(input: BuildInput): Declaration {
  const { shipment: s, classification, payments, drafter, overrides, broker, client } = input;
  const flags: string[] = [];

  const regime: BaseRegime = input.regime ?? "IM40";
  const isExport = regime === "EX10";
  const procedure = isExport ? EX10_PROCEDURE : IM40_PROCEDURE;
  // The Uzbek party is our client: the buyer on import, the seller on export.
  const uzParty = isExport ? s.seller : s.buyer;
  const foreign = isExport ? s.buyer : s.seller;
  const importerName = client?.name || uzParty.name;
  const importerStir = client?.stir || uzParty.tax_id;
  if (!importerStir) flags.push(isExport ? "Exporter STIR is missing (Box 2/9)." : "Importer STIR is missing (Box 8/9).");

  const transportCode = TRANSPORT_CODES[s.transport.mode] ?? "";
  const nature = overrides.transaction_nature_code || drafter?.box24_transaction_nature || DEFAULT_TRANSACTION_NATURE.value;
  if (!overrides.transaction_nature_code) flags.push(`Box 24 transaction nature "${nature}" is a default; confirm against Appendix 9.`);
  const post = overrides.customs_post_code || input.defaultPost || "";
  if (!post) flags.push("Box 29 customs post code is empty; pick it from Appendix 4.");
  if (!procedure.verified) flags.push(`Box 37 procedure code "${procedure.value}" should be confirmed in Instruction #2773.`);

  const totalPackages =
    s.totals.packages ?? s.items.reduce((sum, i) => sum + (i.packages ?? 0), 0);

  const items: DeclarationItem[] = s.items.map((item, idx) => {
    const cls = classification.find((c) => c.line_no === item.line_no);
    const pay = payments.items.find((p) => p.line_no === item.line_no);
    const dr = drafter?.items.find((d) => d.line_no === item.line_no);
    const hs = overrides.hs_codes?.[item.line_no] || cls?.hs_code || item.hs_code_from_docs || "";
    const originAlpha = (item.origin_country || "").toUpperCase();
    const origin = COUNTRIES[originAlpha]?.[0] ?? originAlpha;
    return {
      box32_item_no: idx + 1,
      box31_description:
        dr?.box31_description ||
        [item.description, item.trademark && `TM ${item.trademark}`, item.manufacturer && `mfr. ${item.manufacturer}`]
          .filter(Boolean)
          .join("; "),
      box31_packages: [item.packages, item.package_type].filter((x) => x != null && x !== "").join(" ") || "",
      box33_hs_code: hs,
      box34_origin: origin,
      box35_gross_kg: item.gross_weight_kg,
      box37_procedure: procedure.value,
      box38_net_kg: item.net_weight_kg,
      box41_supp_units: dr?.box41_supp_units ?? (item.quantity != null ? `${item.quantity} ${item.unit ?? ""}`.trim() : null),
      box42_price: item.total_price,
      box43_valuation_method: "1",
      box44_documents: dr?.box44_documents ?? defaultDocs(s),
      box45_customs_value_uzs: pay?.customs_value_uzs ?? 0,
      box46_statistical_value_usd: pay?.statistical_value_usd ?? null,
      box47: pay?.lines ?? [],
    };
  });

  const totalCv = round2(items.reduce((sum, i) => sum + i.box45_customs_value_uzs, 0));
  const country = (c: string | null) => (c ? `${c.toUpperCase()} ${COUNTRIES[c.toUpperCase()]?.[1] ?? ""}`.trim() : "");

  const boxes: Record<string, string> = {
    "1": isExport ? "ЭК 10" : "ИМ 40",
    "2": isExport
      ? party(importerName, client?.address || uzParty.address, importerStir ? `STIR ${importerStir}` : null)
      : party(foreign.name, foreign.address, country(foreign.country)),
    "3": "1 / 1",
    "5": String(items.length),
    "6": String(totalPackages || ""),
    "7": input.reference,
    "8": isExport
      ? party(foreign.name, foreign.address, country(foreign.country))
      : party(importerName, client?.address || uzParty.address, importerStir ? `STIR ${importerStir}` : null),
    "9": party(importerName, null, importerStir ? `STIR ${importerStir}` : null),
    "11": country(foreign.country),
    "12": fmt(totalCv),
    "14": party(broker.company_name, null, [broker.stir && `STIR ${broker.stir}`, broker.license_no && `licence ${broker.license_no}`].filter(Boolean).join(", ")),
    "15": isExport ? "UZ Uzbekistan" : country(s.transport.dispatch_country || s.seller.country),
    "17": isExport ? country(foreign.country) : "UZ Uzbekistan",
    "18": s.transport.vehicle_ids ?? "",
    "20": [s.invoice.incoterms, s.invoice.incoterms_place].filter(Boolean).join(" "),
    "21": s.transport.vehicle_ids ?? "",
    "22": `${payments.currency} ${fmt(s.invoice.total_amount ?? s.items.reduce((a, i) => a + i.total_price, 0))}`,
    "23": `${payments.exchange_rate} UZS/${payments.currency}${payments.rate_date ? ` (${payments.rate_date})` : ""}`,
    "24": nature,
    "25": transportCode,
    "26": transportCode,
    "29": post,
    "30": drafter?.box30_goods_location ?? "",
    "54": [broker.declarant_name, broker.declarant_certificate_no && `cert. ${broker.declarant_certificate_no}`, "signature via E-IMZO"]
      .filter(Boolean)
      .join(", "),
  };
  if (!broker.company_name) flags.push("Broker profile is empty (Box 14). Fill it in Settings.");

  const boxB = Object.entries(payments.totals)
    .map(([code, amount]) => `${code}: ${fmt(amount)} UZS (${payments.items.flatMap((i) => i.lines).concat(payments.fee, payments.extra_fees ?? []).find((l) => l.code === code)?.method ?? "БН"})`)
    .join("; ");

  return {
    regime,
    boxes,
    items,
    boxB: `${boxB}; total ${fmt(payments.grand_total_uzs)} UZS`,
    generated_at: new Date().toISOString(),
    flags: [...flags, ...(drafter?.notes ?? [])],
  };
}

function defaultDocs(s: ShipmentData): string[] {
  const docs: string[] = [];
  if (s.contract.number) docs.push(`Contract ${s.contract.number}${s.contract.date ? ` of ${s.contract.date}` : ""}`);
  if (s.contract.idn) docs.push(`IDN ${s.contract.idn}`);
  if (s.invoice.number) docs.push(`Invoice ${s.invoice.number}${s.invoice.date ? ` of ${s.invoice.date}` : ""}`);
  for (const d of s.documents) {
    if (["cmr", "bill_of_lading", "awb", "certificate_of_origin", "certificate_of_conformity"].includes(d.doc_type) && d.number) {
      docs.push(`${d.doc_type.replace(/_/g, " ").toUpperCase()} ${d.number}`);
    }
  }
  return docs;
}
