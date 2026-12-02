// generate_gtdxml: serialises the draft into the Customs Committee's electronic
// GTD / KTD format ("Электронный формат ГТД, ДТС, КТСТП и КТД (для приема в ЭТО)",
// Tashkent 2023). Element names, order, lengths and cardinality come from
// gtdxml-spec.ts, generated from that document.
//
// The spec defines elements but not the envelope. These choices are ours and are
// listed in every check as assumptions until a real ED1 export confirms them:
// root element (GTDXML / KTDXML, after the accepted file names), UTF-8,
// dates as DD.MM.YYYY, numbers with a dot and the spec's decimals.

import type { BaseRegime, BrokerProfile, CaseOverrides, Client, Declaration, DiffEntry, DocType, GtdXmlCheck, PaymentLine, PaymentsResult, ShipmentData } from "../../shared/types";
import { BOX44_DOCS, COUNTRIES, COUNTRY_RU, TRANSPORT_CODES } from "../knowledge/reference";
import { GTDXML_SPEC, type SpecNode } from "./gtdxml-spec";

type Val = string | number | null | undefined;
interface Group {
  [el: string]: Val | Group[];
}

export interface GtdXmlInput {
  declaration: Declaration;
  payments: PaymentsResult;
  shipment: ShipmentData;
  overrides: CaseOverrides;
  broker: BrokerProfile;
  client: Client | null;
  regime: BaseRegime;
  post: string;
  ktd?: { original: string; reason: string; diff: DiffEntry[]; paymentDiff: Record<string, number> };
  today?: string; // YYYY-MM-DD, for tests
}

export const GTDXML_ASSUMPTIONS = [
  "Root element GTDXML / KTDXML, dates DD.MM.YYYY and dot decimals are not defined in the spec. Confirm with a real ED1 export.",
  "Encoding is UTF-8. ED1 may expect windows-1251 for Cyrillic text; a real ED1 export will show which.",
  "Clearance fee (code 10/11/43) and extra fees are listed under item 1 (T4).",
  "Country and currency codes are the numeric ISO codes (e.g. 156 China, 840 USD).",
];

// ISO 4217 numeric codes for the currencies seen in practice.
const CURRENCY_NUM: Record<string, string> = {
  USD: "840", EUR: "978", RUB: "643", CNY: "156", KZT: "398", KGS: "417", TRY: "949", GBP: "826", JPY: "392", KRW: "410",
  AED: "784", UZS: "860", CHF: "756", INR: "356", TJS: "972", TMT: "934", BYN: "933", AZN: "944", UAH: "980", PLN: "985",
};

const DOC_NAME_RU: Record<DocType, string> = {
  invoice: "Инвойс",
  contract: "Контракт",
  specification: "Спецификация",
  packing_list: "Упаковочный лист",
  cmr: "CMR",
  bill_of_lading: "Коносамент",
  awb: "Авианакладная",
  certificate_of_origin: "Сертификат происхождения",
  certificate_of_conformity: "Сертификат соответствия",
  other: "Прочий документ",
};

// Document type -> Box 44 row of Annex 12 (number for P4T9, letter code for P6T9).
const BOX44_BY_TYPE: Partial<Record<DocType, string>> = {
  invoice: "220",
  packing_list: "222",
  contract: "301",
  cmr: "202",
  bill_of_lading: "203",
  awb: "205",
  certificate_of_conformity: "417",
};
export function box44For(t: DocType, isExport: boolean) {
  const no = t === "certificate_of_origin" ? (isExport ? "702" : "701") : BOX44_BY_TYPE[t];
  return no ? BOX44_DOCS.find((x) => x.no === no) ?? null : null;
}

// Package names in Russian for P9T7 (free text in the spec, no classifier).
const PACKAGE_RU: [RegExp, string][] = [
  [/carton|ctn/i, "Картонная коробка"],
  [/pallet|plt/i, "Поддон"],
  [/bag|sack/i, "Мешок"],
  [/box|case|crate/i, "Ящик"],
  [/drum|barrel/i, "Бочка"],
  [/roll/i, "Рулон"],
  [/bale/i, "Кипа"],
  [/bundle/i, "Связка"],
  [/canister|jerrycan/i, "Канистра"],
  [/container/i, "Контейнер"],
];
const packageRu = (v: string | null | undefined) => {
  if (!v) return null;
  if (/[а-яё]/i.test(v)) return v;
  return PACKAGE_RU.find(([rx]) => rx.test(v))?.[1] ?? v;
};
// Box A letters must be Latin (Regulation 3220 item 85.6(б)).
const latinBox = (b: string) => b.replace(/А/g, "A").replace(/В/g, "B").replace(/С/g, "C").replace(/Д/g, "D");

const VEHICLE_RU: Record<string, string> = { road: "АВТО", rail: "ВАГОН", air: "САМОЛЕТ", sea: "СУДНО", multimodal: "АВТО" };

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const country = (alpha: string | null | undefined) => (alpha ? COUNTRIES[alpha.toUpperCase()]?.[0] ?? null : null);
const firstNum = (s: string | null | undefined) => {
  const m = (s ?? "").replace(/\s/g, "").match(/^\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(",", ".")) : null;
};
const pct = (l: PaymentLine | undefined) => {
  const m = l?.rate_label.match(/(\d+(?:[.,]\d+)?)\s*%/);
  return m ? Number(m[1].replace(",", ".")) : null;
};

export function formatDate(iso: string | null | undefined): string | null {
  const m = (iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null;
}

/**
 * Contract IDN (E-Contract) split into the Box C fields of the spec:
 * P116T1 bank INN (9), P96T1 contract holder INN (9), P97T1 year (2), P98T1 digital code (1),
 * P99T1 registration No. in the bank (spec length 5). Segment order is from the broker; the spec gives
 * only the field names and lengths, which add up to 26 digits.
 */
export function splitIdn(idn: string | null | undefined) {
  const d = (idn ?? "").replace(/\s/g, "");
  if (!/^\d{26,27}$/.test(d)) return null;
  return { bankInn: d.slice(0, 9), holderInn: d.slice(9, 18), year: d.slice(18, 20), code: d.slice(20, 21), regNo: d.slice(21), digits: d.length };
}

/** "26001/01.12.2026/0001234" → post, ISO date, number. */
export function parseGtdNumber(s: string | null | undefined) {
  const m = (s ?? "").trim().match(/^(\d{5})\s*\/\s*(\d{2})\.(\d{2})\.(\d{4})\s*\/\s*(\d+)$/);
  return m ? { post: m[1], date: `${m[4]}-${m[3]}-${m[2]}`, number: m[5] } : null;
}

const minOf = (card: string | undefined) => {
  const m = (card ?? "").match(/\[(\d+)/);
  return m ? Number(m[1]) : 0;
};
const forbidden = (card: string | undefined) => (card ?? "").replace(/\s/g, "") === "[0]";

export function buildGtdXml(input: GtdXmlInput): { xml: string; check: GtdXmlCheck } {
  const { declaration: d, payments: p, shipment: s, overrides: o, broker, client, regime } = input;
  const isKtd = !!input.ktd;
  const isExport = regime === "EX10";
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const declDate = o.declaration_date || today;
  const uz = isExport ? s.seller : s.buyer;
  const foreign = isExport ? s.buyer : s.seller;
  const uzName = client?.name || uz.name;
  const uzAddr = client?.address || uz.address;
  const uzStir = client?.stir || uz.tax_id;
  const assumptions = [...GTDXML_ASSUMPTIONS];

  const n = d.items.length;
  const vehicles = (s.transport.vehicle_ids ?? "").split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
  const transport = TRANSPORT_CODES[s.transport.mode] || null;
  const origins = [...new Set(s.items.map((i) => (i.origin_country ?? "").toUpperCase()).filter(Boolean))];
  const invoiceTotal = s.invoice.total_amount ?? d.items.reduce((a, i) => a + i.box42_price, 0);
  const totalCv = d.items.reduce((a, i) => a + i.box45_customs_value_uzs, 0);
  const orig = isKtd ? parseGtdNumber(input.ktd!.original) : null;
  const idn = splitIdn(s.contract.idn);
  if (isKtd && !orig) assumptions.push('Original GTD number is not in the form "post/DD.MM.YYYY/number", so P19T1–P21T1 are empty.');
  if (!isKtd) assumptions.push("P20T1 (GTD date) is set to the declaration date; ED1 replaces it on registration.");

  const consignor = isExport ? { name: uzName, addr: uzAddr, stir: uzStir } : { name: foreign.name, addr: foreign.address, stir: null };
  const consignee = isExport ? { name: foreign.name, addr: foreign.address, stir: null } : { name: uzName, addr: uzAddr, stir: uzStir };

  const t1: Group = {
    P2T1: null, // blank number: assigned by the form, not known to the draft
    P3T1: isExport ? "ЭК" : "ИМ",
    P4T1: isExport ? "10" : "40",
    P6T1: consignor.name,
    P7T1: consignor.addr,
    P10T1: consignor.stir,
    P15T1: Math.ceil(Math.max(0, n - 1) / 3),
    P17T1: n,
    P18T1: s.totals.packages ?? (s.items.reduce((a, i) => a + (i.packages ?? 0), 0) || null),
    P19T1: isKtd ? orig?.post : input.post || null,
    P20T1: formatDate(isKtd ? orig?.date : declDate),
    P21T1: isKtd ? orig?.number : null,
    P22T1: consignee.name,
    P23T1: consignee.addr,
    P27T1: consignee.stir,
    P31T1: uzName,
    P32T1: uzAddr,
    P34T1: uzStir,
    P36T1: country(foreign.country),
    P37T1: totalCv,
    P38T1: p.usd_rate,
    P39T1: broker.company_name || null,
    P40T1: broker.address || null,
    P41T1: broker.stir || null,
    P42T1: broker.license_no || null,
    P44T1: isExport ? "860" : country(s.transport.dispatch_country || s.seller.country),
    P45T1: origins.length === 1 ? COUNTRY_RU[origins[0]] ?? null : origins.length > 1 ? "РАЗНЫЕ" : null,
    P46T1: isExport ? country(foreign.country) : "860",
    P47T1: vehicles.length || null,
    P49T1: 0,
    P51T1: s.invoice.incoterms,
    P54T1: s.invoice.incoterms_place,
    P55T1: vehicles.length || null,
    P57T1: CURRENCY_NUM[p.currency] ?? null,
    P58T1: invoiceTotal,
    P59T1: p.exchange_rate,
    P61T1: d.boxes["24"] || null,
    P63T1: transport,
    P64T1: transport,
    P84T1: broker.city || null,
    P209T1: broker.declarant_name || null,
    P85T1: formatDate(today),
    P86T1: broker.declarant_pinfl || null,
    P210T1: o.declarant_seq_no || null,
    P87T1: broker.phone || null,
    P211T1: broker.email || null,
    P104T1: formatDate(o.arrival_date),
    P115T1: "0",
    P116T1: idn?.bankInn,
    P96T1: idn?.holderInn,
    P97T1: idn?.year,
    P98T1: idn?.code,
    P99T1: idn?.regNo,
    P78T1: o.principal_info || null,
    P79T1: o.storage_responsible || null,
    P208T1: o.poa_info || null,
    P230T1: isKtd ? o.ktd_change_code || null : null,
    P231T1: isKtd ? o.ktd_payment_effect_code || null : null,
    P232T1: isKtd ? (input.ktd!.diff.some((c) => ["12", "22", "42", "45"].includes(c.box)) ? 1 : 0) : null,
  };
  if (isKtd) assumptions.push("P232T1 (KTD Box 27, DTS data changed) is set to 1 when Box 12, 22, 42 or 45 changed, otherwise 0.");
  if (!p.currency || !CURRENCY_NUM[p.currency]) assumptions.push(`No numeric code known for currency "${p.currency}" (P57T1).`);

  if (isKtd) {
    const seen = new Set<string>();
    t1.T40 = input.ktd!.diff
      .filter((c) => {
        const k = `${c.box}.${c.item ?? ""}`;
        return seen.has(k) ? false : (seen.add(k), true);
      })
      .map((c) => ({ P3T40: latinBox(c.box), P4T40: c.item ?? null }));
    // Regulation 3220 item 85.6(в): code 60 when the item count (Box 5) or Box 32 changes.
    if (input.ktd!.diff.some((c) => c.box === "5" || c.box === "32")) (t1.T40 as Group[]).push({ P3T40: "60" });
  }

  const docs = s.documents.filter((x) => x.doc_type !== "other");
  // A KTD carries only the items being changed (Regulation 3220 item 85.5): P220T2 numbers them in the KTD,
  // P8T2 keeps the item number in the original GTD. The KTD fee goes to Box B, not to T4.
  const changedItems = new Set(isKtd ? input.ktd!.diff.map((c) => c.item).filter((x): x is number => x != null) : []);
  const goods = d.items.map((it, idx) => ({ it, idx })).filter(({ it }) => !isKtd || changedItems.has(it.box32_item_no));
  if (isKtd) t1.P17T1 = goods.length || null;
  const skipped = new Set<string>();
  t1.T2 = goods.map(({ it, idx }, k) => {
    const ex = s.items[idx];
    const lines = [...it.box47, ...(k === 0 && !isKtd ? [p.fee, ...(p.extra_fees ?? [])] : [])];
    const supp = firstNum(it.box41_supp_units);
    const packages = firstNum(it.box31_packages);
    // Never emit a T9 without its mandatory P4T9: documents with no Annex 12 row are left out and listed.
    const t9: Group[] = [];
    for (const x of docs) {
      const ref = box44For(x.doc_type, isExport);
      if (!ref) {
        skipped.add(DOC_NAME_RU[x.doc_type]);
        continue;
      }
      t9.push({ P4T9: ref.no, P6T9: ref.code, P7T9: x.number, P8T9: formatDate(x.date) });
    }
    return {
      P3T2: k === 0 ? 1 : Math.ceil(k / 3) + 1,
      P4T2: it.box31_description,
      P200T2: ex?.trademark ?? null,
      P5T2: uzStir,
      P6T2: supp,
      P7T2: packages,
      P8T2: it.box32_item_no,
      P220T2: isKtd ? k + 1 : null,
      P9T2: it.box33_hs_code || null,
      P10T2: it.box34_origin || null,
      P11T2: it.box35_gross_kg,
      P16T2: "00",
      P17T2: "000",
      P18T2: it.box38_net_kg,
      P21T2: it.box42_price,
      P23T2: it.box45_customs_value_uzs,
      P24T2: it.box46_statistical_value_usd,
      P34T2: pct(it.box47.find((l) => l.code === "20" || l.code === "25")),
      P35T2: pct(it.box47.find((l) => l.code === "27" || l.code === "28")),
      P36T2: pct(it.box47.find((l) => l.code === "29")),
      P42T2: ex?.manufacturer ?? null,
      T4: lines.map((l) => ({ P3T4: l.code, P4T4: l.base_uzs || null, P6T4: pct(l), P9T4: l.amount_uzs, P10T4: l.method })),
      T7: [{ P4T7: 1, P5T7: it.box31_description, P6T7: it.box38_net_kg, P7T7: supp, P8T7: packages, P9T7: packageRu(ex?.package_type) }],
      T9: t9,
    };
  });
  if (skipped.size) assumptions.push(`Not in Box 44 (no Annex 12 row): ${[...skipped].join(", ")}.`);
  if (idn) assumptions.push("Contract IDN is split into Box C: P116T1 bank INN, P96T1 holder INN, P97T1 year, P98T1 code, P99T1 bank reg. No. (segment order from the broker; the spec gives field names and lengths only).");
  else if (s.contract.idn) assumptions.push(`Contract IDN "${s.contract.idn}" is not 26–27 digits, so Box C (P116T1, P96T1–P99T1) is empty.`);

  if (isKtd) {
    // Regulation 3220 item 85.6(1): KTD Box B holds the fee for amending the GTD, payment code 43.
    t1.T3 = [{ P3T3: p.fee.code, P4T3: p.fee.amount_uzs }];
  }
  t1.T5 = vehicles.map((v) => ({ P3T5: v, P4T5: VEHICLE_RU[s.transport.mode] ?? null, P5T5: country(o.vehicle_country) }));
  t1.T6 = vehicles.map((v) => ({ P3T6: v, P4T6: VEHICLE_RU[s.transport.mode] ?? null }));

  // ---- serialise in spec order and check against it ----
  const mode = isKtd ? "ktd" : "gtd";
  const check: GtdXmlCheck = { missing: [], too_long: [], assumptions, filled: 0 };
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];
  out.push(`<!-- Draft prepared by YukLaGo from the customs XML spec (2023). Review it and sign with E-IMZO before submitting. -->`);
  const root = isKtd ? "KTDXML" : "GTDXML";
  out.push(`<${root}>`);

  const fmtVal = (node: SpecNode, v: Val): string | null => {
    if (v == null || v === "") return null;
    if (node.type === "N") {
      const num = typeof v === "number" ? v : Number(String(v).replace(",", "."));
      if (!Number.isFinite(num)) return String(v);
      if (node.dec) return num.toFixed(node.dec);
      // No decimals given (some rows of the spec table lost that column): keep the value, at most 6 places.
      return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(6)));
    }
    if (node.type === "D") return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? formatDate(String(v)) : String(v);
    return String(v).replace(/\s+/g, " ").trim() || null;
  };

  const walk = (node: SpecNode, g: Group, path: string, depth: number) => {
    const pad = "  ".repeat(depth);
    out.push(`${pad}<${node.el}>`);
    for (const ch of node.children ?? []) {
      const card = ch[mode];
      if (forbidden(card)) continue;
      const need = minOf(card) > 0;
      if (ch.children) {
        const list = (g[ch.el] as Group[] | undefined) ?? [];
        if (!list.length && need) check.missing.push({ path: `${path}/${ch.el}`, el: ch.el, desc: ch.desc });
        list.forEach((sub, i) => walk(ch, sub, `${path}/${ch.el}[${i + 1}]`, depth + 1));
        continue;
      }
      const v = fmtVal(ch, g[ch.el] as Val);
      if (v == null) {
        if (need) check.missing.push({ path: `${path}/${ch.el}`, el: ch.el, desc: ch.desc });
        continue;
      }
      const len = ch.type === "N" ? v.replace(/[.-]/g, "").length : v.length;
      if (ch.len && ch.type !== "D" && len > ch.len) check.too_long.push({ path: `${path}/${ch.el}`, el: ch.el, desc: ch.desc, max: ch.len, len });
      check.filled++;
      out.push(`${pad}  <${ch.el}>${esc(v)}</${ch.el}>`);
    }
    out.push(`${pad}</${node.el}>`);
  };
  walk(GTDXML_SPEC, t1, "T1", 1);
  out.push(`</${root}>`);
  return { xml: out.join("\n") + "\n", check };
}
