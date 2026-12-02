// Zod schemas for every agent's structured result. They double as the
// JSON Schema for the `submit_result` tool and as the runtime validator.
import { z } from "zod";

const n = z.number().nullable();
const s = z.string().nullable();

const party = z.object({
  name: s,
  address: s,
  country: s.describe("ISO 3166-1 alpha-2, e.g. CN"),
  tax_id: s.describe("STIR/INN for Uzbek companies, 9 digits"),
});

export const ShipmentSchema = z.object({
  documents: z.array(
    z.object({
      file_name: z.string(),
      doc_type: z.enum([
        "invoice",
        "contract",
        "specification",
        "packing_list",
        "cmr",
        "bill_of_lading",
        "awb",
        "certificate_of_origin",
        "certificate_of_conformity",
        "other",
      ]),
      number: s,
      date: s.describe("YYYY-MM-DD"),
      summary: z.string(),
    }),
  ),
  seller: party,
  buyer: party,
  contract: z.object({
    number: s,
    date: s,
    total_amount: n,
    currency: s,
    idn: s.describe("E-Contract IDN if printed on any document"),
    valid_until: s,
  }),
  invoice: z.object({
    number: s,
    date: s,
    currency: s.describe("ISO 4217 alpha code"),
    total_amount: n,
    incoterms: s.describe("Incoterms 2020 three-letter code"),
    incoterms_place: s,
  }),
  transport: z.object({
    mode: z.enum(["road", "rail", "air", "sea", "multimodal", "unknown"]),
    vehicle_ids: s,
    dispatch_country: s,
    freight_cost: n.describe("Transport cost up to the Uzbek border if stated separately, else total freight"),
    freight_currency: s,
    freight_included_in_invoice: z.boolean().nullable(),
    freight_after_border: n.describe("Part of the freight for carriage beyond the Uzbek border (inside Uzbekistan for imports, abroad for exports) if a document states it separately"),
    insurance_cost: n,
  }),
  items: z.array(
    z.object({
      line_no: z.number().int(),
      description: z.string(),
      hs_code_from_docs: s,
      quantity: n,
      unit: s,
      unit_price: n,
      total_price: z.number(),
      net_weight_kg: n,
      gross_weight_kg: n,
      packages: n,
      package_type: s,
      origin_country: s.describe("ISO alpha-2"),
      manufacturer: s,
      trademark: s,
    }),
  ),
  totals: z.object({ packages: n, net_weight_kg: n, gross_weight_kg: n }),
  discrepancies: z.array(z.object({ severity: z.enum(["error", "warning", "info"]), message: z.string() })),
});

export const ClassificationSchema = z.object({
  items: z.array(
    z.object({
      line_no: z.number().int(),
      hs_code: z.string().describe("10-digit TN VED code of Uzbekistan, digits only"),
      tnved_description: z.string(),
      confidence: z.number().min(0).max(1),
      reasoning: z.string().describe("Short: which GRI / heading notes decide it"),
      alternatives: z.array(z.object({ code: z.string(), why: z.string() })),
      duty_rate_pct: n.describe("Ad valorem import duty %, best available"),
      duty_specific: z
        .object({ amount: z.number(), currency: z.string(), per: z.string().describe("kg or unit") })
        .nullable(),
      excise_rate_pct: n,
      excise_note: s,
      non_tariff: z.array(z.string()).describe("Certificates/permits likely required, e.g. certificate of conformity"),
      rate_source: s.describe("URL the rate came from, or 'model estimate'"),
    }),
  ),
});

export const ComplianceSchema = z.object({
  findings: z.array(
    z.object({
      severity: z.enum(["error", "warning", "info"]),
      box: s,
      message: z.string(),
      fix: s,
    }),
  ),
  summary: z.string(),
});

export const DrafterSchema = z.object({
  items: z.array(
    z.object({
      line_no: z.number().int(),
      box31_description: z.string(),
      box41_supp_units: s,
      box44_documents: z.array(z.string()),
    }),
  ),
  box24_transaction_nature: s,
  box30_goods_location: s,
  notes: z.array(z.string()),
});

export type ShipmentOut = z.infer<typeof ShipmentSchema>;
export type ClassificationOut = z.infer<typeof ClassificationSchema>;
export type ComplianceOut = z.infer<typeof ComplianceSchema>;
export type DrafterOut = z.infer<typeof DrafterSchema>;

export function toInputSchema(schema: z.ZodType): { type: "object"; [k: string]: unknown } {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json["$schema"];
  return json as { type: "object"; [k: string]: unknown };
}
