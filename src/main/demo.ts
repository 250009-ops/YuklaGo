// Demo mode: lets someone try the full workflow on the bundled sample
// documents without an API key. Agent outputs here are canned for those
// samples only, and every rate is labelled as demo data.

import type { DrafterOutput, HsClassification, ShipmentData } from "../shared/types";
import type { ComplianceOut } from "./agents/schemas";

export const DEMO_RATE = { USD: 12050, date: null as string | null, source: "Demo rate (CBU feed not used)" };

export const DEMO_SHIPMENT: ShipmentData = {
  documents: [
    { file_name: "contract_TSI-2026-014.txt", doc_type: "contract", number: "TSI-2026-014", date: "2026-09-15", summary: "Supply contract for household electrical goods, USD 150,000, FCA Shenzhen, valid to 2027-12-31, IDN printed." },
    { file_name: "invoice_BW-INV-7781.txt", doc_type: "invoice", number: "BW-INV-7781", date: "2026-11-18", summary: "3 lines of household appliances, USD 30,400.00, FCA Shenzhen." },
    { file_name: "packing_list_BW-PL-7781.txt", doc_type: "packing_list", number: "BW-PL-7781", date: "2026-11-18", summary: "500 cartons on 20 pallets, net 3,730 kg, gross 4,380 kg." },
    { file_name: "cmr_CMR-558120.txt", doc_type: "cmr", number: "CMR-558120", date: "2026-11-20", summary: "Road transport Shenzhen to Tashkent via Kazakhstan; freight to Yallama border USD 2,900." },
  ],
  seller: { name: "Brightway Home Appliances Co., Ltd.", address: "88 Nanshan Ave, Shenzhen, Guangdong", country: "CN", tax_id: null },
  buyer: { name: "TOSHKENT SAVDO INVEST LLC", address: "12 Amir Temur str., Tashkent", country: "UZ", tax_id: "305123456" },
  contract: { number: "TSI-2026-014", date: "2026-09-15", total_amount: 150000, currency: "USD", idn: "20012345630512345626100187", valid_until: "2027-12-31" },
  invoice: { number: "BW-INV-7781", date: "2026-11-18", currency: "USD", total_amount: 30400, incoterms: "FCA", incoterms_place: "Shenzhen" },
  transport: { mode: "road", vehicle_ids: "01 A 777 AA / 01 XA 1234", dispatch_country: "CN", freight_cost: 3200, freight_currency: "USD", freight_included_in_invoice: false, freight_after_border: 300, insurance_cost: null },
  items: [
    { line_no: 1, description: "Electric kettle, stainless steel, 1.7 L, 2200 W", hs_code_from_docs: null, quantity: 1200, unit: "pcs", unit_price: 9.5, total_price: 11400, net_weight_kg: 1320, gross_weight_kg: 1560, packages: 200, package_type: "cartons", origin_country: "CN", manufacturer: "Brightway Home Appliances Co., Ltd.", trademark: "BRIGHTWAY" },
    { line_no: 2, description: "LED panel light 600x600 mm, 40 W, 220 V", hs_code_from_docs: null, quantity: 800, unit: "pcs", unit_price: 14, total_price: 11200, net_weight_kg: 1760, gross_weight_kg: 2040, packages: 200, package_type: "cartons", origin_country: "CN", manufacturer: "Brightway Home Appliances Co., Ltd.", trademark: "BRIGHTWAY" },
    { line_no: 3, description: "Hair dryer, 1800 W, with diffuser", hs_code_from_docs: null, quantity: 1000, unit: "pcs", unit_price: 7.8, total_price: 7800, net_weight_kg: 650, gross_weight_kg: 780, packages: 100, package_type: "cartons", origin_country: "CN", manufacturer: "Brightway Home Appliances Co., Ltd.", trademark: "BRIGHTWAY" },
  ],
  totals: { packages: 500, net_weight_kg: 3730, gross_weight_kg: 4380 },
  discrepancies: [
    { severity: "info", message: "Specification No. 1 (USD 60,000) is referenced in the contract but not attached; invoice total USD 30,400 fits within it." },
    { severity: "warning", message: "No certificate of origin attached; the most-favoured-nation duty rate will apply." },
  ],
};

export const DEMO_CLASSIFICATION: HsClassification[] = [
  { line_no: 1, hs_code: "8516710000", tnved_description: "Electro-thermic coffee or tea makers", confidence: 0.86, reasoning: "Electric kettle is an electro-thermic domestic appliance for making tea: heading 8516, subheading 8516 71.", alternatives: [{ code: "8516790009", why: "Other electro-thermic appliances, if not considered a tea maker" }], duty_rate_pct: 10, duty_specific: null, excise_rate_pct: null, excise_note: null, non_tariff: ["Certificate of conformity (electrical safety)"], rate_source: "demo data, not a real rate" },
  { line_no: 2, hs_code: "9405110009", tnved_description: "Luminaires designed for use solely with LED light sources, ceiling or wall", confidence: 0.74, reasoning: "Ceiling panel luminaire with integrated LEDs: heading 9405, HS 2022 subheading 9405 11.", alternatives: [{ code: "9405190009", why: "Other ceiling/wall luminaires if LEDs are replaceable" }], duty_rate_pct: 15, duty_specific: null, excise_rate_pct: null, excise_note: null, non_tariff: ["Certificate of conformity (electrical safety)"], rate_source: "demo data, not a real rate" },
  { line_no: 3, hs_code: "8516310000", tnved_description: "Hair dryers", confidence: 0.95, reasoning: "Electro-thermic hairdressing apparatus, hair dryers: 8516 31.", alternatives: [], duty_rate_pct: 10, duty_specific: null, excise_rate_pct: null, excise_note: null, non_tariff: ["Certificate of conformity (electrical safety)"], rate_source: "demo data, not a real rate" },
];

export const DEMO_COMPLIANCE: ComplianceOut = {
  summary: "Contract is registered (IDN present), amounts fit, dates consistent. Freight must be added to the customs value (FCA).",
  findings: [
    { severity: "warning", box: "45", message: "FCA Shenzhen: transport to the Uzbek border (USD 2,900 per CMR) is not in the invoice price and must be added to the customs value.", fix: "Already added by the valuation agent from the CMR." },
    { severity: "info", box: "44", message: "Specification No. 1 is referenced but not attached. Check it is added to the contract in E-Contract.", fix: "Open contract.customs.uz and confirm specification 1 (USD 60,000)." },
  ],
};

export const DEMO_DRAFTER: DrafterOutput = {
  items: [
    { line_no: 1, box31_description: "Чайник электрический из нержавеющей стали, объём 1,7 л, мощность 2200 Вт, 220 В. Товарный знак BRIGHTWAY. Производитель Brightway Home Appliances Co., Ltd. (Китай). 1200 шт.", box41_supp_units: "1200 шт", box44_documents: ["Контракт TSI-2026-014 от 2026-09-15", "IDN 20012345630512345626100187", "Инвойс BW-INV-7781 от 2026-11-18", "CMR CMR-558120 от 2026-11-20", "Упаковочный лист BW-PL-7781"] },
    { line_no: 2, box31_description: "Светильник светодиодный потолочный (панель) 600x600 мм, 40 Вт, 220 В. Товарный знак BRIGHTWAY. Производитель Brightway Home Appliances Co., Ltd. (Китай). 800 шт.", box41_supp_units: "800 шт", box44_documents: ["Контракт TSI-2026-014 от 2026-09-15", "IDN 20012345630512345626100187", "Инвойс BW-INV-7781 от 2026-11-18", "CMR CMR-558120 от 2026-11-20", "Упаковочный лист BW-PL-7781"] },
    { line_no: 3, box31_description: "Фен для волос электрический, 1800 Вт, с насадкой-диффузором. Товарный знак BRIGHTWAY. Производитель Brightway Home Appliances Co., Ltd. (Китай). 1000 шт.", box41_supp_units: "1000 шт", box44_documents: ["Контракт TSI-2026-014 от 2026-09-15", "IDN 20012345630512345626100187", "Инвойс BW-INV-7781 от 2026-11-18", "CMR CMR-558120 от 2026-11-20", "Упаковочный лист BW-PL-7781"] },
  ],
  box24_transaction_nature: null,
  box30_goods_location: null,
  notes: ["Box 30: the temporary storage warehouse is not named in the documents."],
};

export const DEMO_THINKING: Record<string, string> = {
  intake: "Four documents: contract, invoice, packing list, CMR. Matching the three invoice lines to the packing list by description… weights and cartons line up (500 cartons, 4,380 kg gross). Incoterms FCA Shenzhen, so freight to the border matters; the CMR gives USD 2,900 to Yallama. IDN is printed in the contract.",
  classifier: "Kettle: electro-thermic tea maker, 8516 71. LED panel: HS 2022 split 9405 11 for LED-only luminaires, ceiling type. Hair dryer: 8516 31. All need a certificate of conformity for electrical safety.",
  compliance: "Contract USD 150,000 ≥ specification USD 60,000 ≥ invoice USD 30,400. Invoice date inside validity. FCA means freight to the border must be added to customs value.",
  drafter: "Writing Box 31 descriptions in Russian with power, voltage, brand and manufacturer; Box 44 lists the contract, IDN, invoice, CMR and packing list.",
  reviewer: "Summarising totals and the open items for the declarant.",
};

export function demoReview(totalUzs: string, lines: string[], errors: number): string {
  return `**Verdict:** ${errors ? `${errors} item(s) block signing` : "the draft is complete; confirm the flagged rates before signing"}. *(Demo mode: canned agent output and demo rates.)*

**Payments (UZS)**
${lines.map((l) => `- ${l}`).join("\n")}
- **Total: ${totalUzs}**

**Fix before signing**
- Confirm the duty rates (shown as AI estimates) on the Payments tab.
- Box 29 customs post and Box 30 goods location are empty.

**Double-check**
- HS 9405 11 for the LED panels (74% confidence).
- Specification No. 1 is registered in E-Contract.

**Next steps**
1. Get certificates of conformity via singlewindow.uz.
2. Pay the amounts in Box B.
3. Load the draft in ed1.customs.uz, review, sign with E-IMZO.`;
}
