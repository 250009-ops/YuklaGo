// Deterministic Box 47 calculator. No LLM math: every number shown to the
// declarant comes from this file.
//
// Import (IM-40):
//   Customs value (UZS) = (price + transport/insurance to the UZ border − transport after the border) x CBU rate
//   Duty   = customs value x duty rate   (or the specific rate, whichever is higher)
//   Excise = customs value x excise rate
//   VAT    = (customs value + duty + excise) x 12%
// Export (EX-10):
//   Customs value = price − transport beyond the UZ border; export duty (usually 0%)
// Clearance fee (PKM No. 55): bands by USD customs value, in BRV; corrections (KTD) 25% BRV.

import type {
  BaseRegime,
  CaseOverrides,
  HsClassification,
  ItemPayments,
  OriginTreatment,
  PaymentLine,
  PaymentMethod,
  PaymentsResult,
  Settings,
  ShipmentData,
  TariffEntry,
} from "../../shared/types";
import { CIS_FTA, FEE_SOURCE, INCOTERMS, PAYMENT_CODES } from "../knowledge/reference";
import { lookupTariff } from "./tariff";

export type FeeSettings = Pick<
  Settings,
  | "vat_rate_pct"
  | "brv_uzs"
  | "fee_mode"
  | "fee_tiers"
  | "fee_percent"
  | "fee_min_brv"
  | "fee_max_brv"
  | "fee_fixed_brv"
  | "fee_ktd_brv"
  | "fee_transit_processing_brv"
  | "fee_after_hours_brv"
  | "fee_preliminary_discount_pct"
  | "non_mfn_multiplier"
>;

export interface PaymentInput {
  shipment: ShipmentData;
  classification: HsClassification[];
  overrides: CaseOverrides;
  settings: FeeSettings;
  rates: Record<string, number>; // UZS per 1 unit of currency
  rateDate: string | null;
  rateSource: string;
  regime?: BaseRegime;
  isCorrection?: boolean;
  tariff?: TariffEntry[];
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Origin treatment the app suggests when the declarant hasn't chosen one. */
export function suggestOriginTreatment(s: ShipmentData): OriginTreatment {
  const hasCert = s.documents.some((d) => d.doc_type === "certificate_of_origin");
  const origins = new Set(s.items.map((i) => (i.origin_country || "").toUpperCase()));
  if (hasCert && origins.size > 0 && [...origins].every((o) => CIS_FTA.includes(o))) return "preferential";
  return "mfn";
}

export function feeForDeclaration(
  totalCvUsd: number | null,
  totalCvUzs: number,
  settings: FeeSettings,
  opts: { isCorrection: boolean; afterHours?: boolean; preliminary: boolean; transit?: boolean },
): { amount: number; label: string; code: string; name: string; source: string } {
  const brv = settings.brv_uzs;
  if (opts.isCorrection) {
    return {
      amount: round2(settings.fee_ktd_brv * brv),
      label: `${settings.fee_ktd_brv * 100}% BRV`,
      code: PAYMENT_CODES.ktd_fee.value,
      name: "Fee for amending the declaration (KTD)",
      source: `${FEE_SOURCE}, item 2`,
    };
  }
  if (opts.transit) {
    return {
      amount: round2(settings.fee_transit_processing_brv * brv),
      label: `${settings.fee_transit_processing_brv * 100}% BRV`,
      code: PAYMENT_CODES.fee_transit.value,
      name: "Clearance fee, processing / transit",
      source: `${FEE_SOURCE}, item 1b`,
    };
  }
  let base: number;
  let label: string;
  let source = FEE_SOURCE;
  if (settings.fee_mode === "tiered") {
    if (totalCvUsd == null) {
      // Without a USD rate we can't pick the band; use the top band reached by UZS/0 → highest safe guess is unknown.
      base = settings.fee_tiers[0].brv * brv;
      label = `${settings.fee_tiers[0].brv} BRV (USD rate missing — band not checked)`;
    } else {
      const tier = settings.fee_tiers.find((t) => t.up_to_usd == null || totalCvUsd <= t.up_to_usd) ?? settings.fee_tiers[settings.fee_tiers.length - 1];
      base = tier.brv * brv;
      label = `${tier.brv} BRV (customs value ${Math.round(totalCvUsd).toLocaleString("en-US")} USD)`;
    }
  } else if (settings.fee_mode === "fixed_brv") {
    base = settings.fee_fixed_brv * brv;
    label = `${settings.fee_fixed_brv} BRV`;
    source = "Settings (custom rule)";
  } else {
    const min = settings.fee_min_brv * brv;
    const max = settings.fee_max_brv > 0 ? settings.fee_max_brv * brv : Infinity;
    base = Math.min(Math.max(totalCvUzs * (settings.fee_percent / 100), min), max);
    label = `${settings.fee_percent}% of customs value`;
    source = "Settings (custom rule)";
  }
  if (opts.preliminary && settings.fee_preliminary_discount_pct > 0) {
    base = base * (1 - settings.fee_preliminary_discount_pct / 100);
    label += ` − ${settings.fee_preliminary_discount_pct}% preliminary declaration`;
  }
  return { amount: round2(base), label, code: PAYMENT_CODES.fee.value, name: "Customs clearance fee", source };
}

export function calculatePayments(input: PaymentInput): PaymentsResult {
  const { shipment, classification, overrides, settings } = input;
  const regime: BaseRegime = input.regime ?? "IM40";
  const isExport = regime === "EX10";
  const tariff = input.tariff ?? [];
  const notes: string[] = [];
  const currency = (shipment.invoice.currency || "USD").toUpperCase();
  const method = (code: string): PaymentMethod => overrides.payment_methods?.[code] ?? "БН";

  const rate = overrides.exchange_rate ?? input.rates[currency] ?? (currency === "UZS" ? 1 : NaN);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error(`No exchange rate for ${currency}. Enter the CBU rate on the Payments tab.`);
  }
  const usdRate = overrides.usd_rate ?? input.rates["USD"] ?? (currency === "USD" ? rate : null);
  const rateSource = overrides.exchange_rate ? "Entered by declarant" : input.rateSource;

  // ---- Transport and insurance relative to the Uzbek border ---------------
  const inc = shipment.invoice.incoterms ? INCOTERMS[shipment.invoice.incoterms.toUpperCase()] : undefined;
  const t = shipment.transport;
  let freightAdd = 0; // in invoice currency, added to the price
  let freightDeduct = 0; // in invoice currency, deducted from the price
  let insuranceAdd = 0;
  const toInvoiceCurrency = (amount: number, cur: string | null) => {
    const c = (cur || currency).toUpperCase();
    if (c === currency) return amount;
    const r = c === "UZS" ? 1 : input.rates[c];
    if (!r) {
      notes.push(`Freight is in ${c} but no ${c} rate is loaded; freight was not converted.`);
      return 0;
    }
    return (amount * r) / rate;
  };

  if (overrides.freight_uzs_to_border != null && !isExport) {
    freightAdd = overrides.freight_uzs_to_border / rate;
    notes.push("Transport cost to the border was entered by the declarant.");
  } else if (!isExport && inc && !inc.includesMainCarriage) {
    if (t.freight_cost != null && t.freight_included_in_invoice !== true) {
      const toBorder = t.freight_cost - (t.freight_after_border ?? 0);
      freightAdd = toInvoiceCurrency(toBorder, t.freight_currency);
      notes.push(
        `Incoterms ${shipment.invoice.incoterms}: transport to the Uzbek border added to the customs value${t.freight_after_border ? " (carriage inside Uzbekistan excluded)" : ""}.`,
      );
    } else if (t.freight_included_in_invoice !== true) {
      notes.push(
        `Incoterms ${shipment.invoice.incoterms} does not include transport to the Uzbek border, but no freight cost was found. The customs value is understated until it is added.`,
      );
    }
  } else if (inc && inc.includesMainCarriage) {
    // Price already includes carriage. Costs beyond the border (inside UZ for
    // import, abroad for export) must not inflate/deflate the value.
    if (t.freight_after_border != null && t.freight_after_border > 0) {
      freightDeduct = toInvoiceCurrency(t.freight_after_border, t.freight_currency);
      notes.push(
        isExport
          ? `Incoterms ${shipment.invoice.incoterms}: transport beyond the Uzbek border deducted from the customs value.`
          : `Incoterms ${shipment.invoice.incoterms}: price includes delivery past the border; the stated carriage inside Uzbekistan was deducted (not double-counted).`,
      );
    } else if (!isExport && /tashkent|toshkent|ташкент/i.test(shipment.invoice.incoterms_place ?? "")) {
      notes.push(
        `Incoterms ${shipment.invoice.incoterms} ${shipment.invoice.incoterms_place}: price includes carriage inside Uzbekistan. If that cost is stated separately, enter it so it can be excluded.`,
      );
    }
  } else if (!inc) {
    notes.push("Incoterms not found in the documents; customs value assumes the price already includes delivery to the border.");
  }
  if (!isExport && inc && !inc.includesInsurance && t.insurance_cost != null) {
    insuranceAdd = toInvoiceCurrency(t.insurance_cost, t.freight_currency);
  }

  // Allocate by gross weight when every item has one, else by value.
  const items = shipment.items;
  const totalValue = items.reduce((s, i) => s + (i.total_price || 0), 0);
  const allHaveGross = items.length > 0 && items.every((i) => (i.gross_weight_kg ?? 0) > 0);
  const totalGross = allHaveGross ? items.reduce((s, i) => s + (i.gross_weight_kg ?? 0), 0) : 0;
  const share = (i: (typeof items)[number]) =>
    allHaveGross ? (i.gross_weight_kg ?? 0) / totalGross : totalValue > 0 ? i.total_price / totalValue : 1 / items.length;
  if (freightAdd > 0 || freightDeduct > 0) notes.push(`Transport cost allocated to items by ${allHaveGross ? "gross weight" : "invoice value"}.`);

  const origin = overrides.origin_treatment ?? suggestOriginTreatment(shipment);
  if (!isExport && !overrides.origin_treatment && origin === "preferential") {
    notes.push("Certificate of origin from a CIS FTA country found: preferential (0%) duty applied. Confirm the ST-1 certificate.");
  }
  if (!isExport && origin === "non_mfn") notes.push(`Non-MFN origin: duty rates multiplied by ${settings.non_mfn_multiplier}.`);

  const vatRate = settings.vat_rate_pct / 100;
  const result: ItemPayments[] = items.map((item) => {
    const cls = classification.find((c) => c.line_no === item.line_no);
    const hs = overrides.hs_codes?.[item.line_no] ?? cls?.hs_code ?? item.hs_code_from_docs ?? "";
    const tar = lookupTariff(tariff, hs);

    const freightAlloc = (freightAdd - freightDeduct) * share(item);
    const insAlloc = insuranceAdd * share(item);
    const cv = round2((item.total_price + freightAlloc + insAlloc) * rate);
    const lines: PaymentLine[] = [];

    if (isExport) {
      const ovr = overrides.duty_rates?.[item.line_no];
      const pct = ovr ?? tar?.entry.export_duty_pct ?? 0;
      const src = ovr != null ? "declarant" : tar?.entry.export_duty_pct != null ? `tariff table (${tar.entry.code})` : "default 0% (no export duty listed)";
      if (pct > 0) {
        lines.push({
          code: PAYMENT_CODES.export_duty.value,
          name: "Export customs duty",
          base_uzs: cv,
          rate_label: `${pct}%`,
          amount_uzs: round2(cv * (pct / 100)),
          verified: ovr != null || tar?.entry.export_duty_pct != null,
          method: method(PAYMENT_CODES.export_duty.value),
          source: src,
        });
      }
    } else {
      // ---- Duty rate precedence: declarant > tariff table > AI estimate ----
      const ovr = overrides.duty_rates?.[item.line_no];
      let dutyPct: number;
      let dutyVerified: boolean;
      let dutySource: string;
      let spec = null as { amount: number; currency: string; per: string } | null;
      if (ovr != null) {
        dutyPct = ovr;
        dutyVerified = true;
        dutySource = "declarant";
      } else if (tar && tar.entry.duty_pct != null) {
        dutyPct = tar.entry.duty_pct;
        spec = tar.entry.specific;
        dutyVerified = true;
        dutySource = `tariff table (${tar.entry.code})`;
      } else {
        dutyPct = cls?.duty_rate_pct ?? 0;
        spec = cls?.duty_specific ?? null;
        dutyVerified = false;
        dutySource = cls?.rate_source ?? "AI estimate";
      }
      let dutyLabel = `${dutyPct}%`;
      let duty = round2(cv * (dutyPct / 100));
      if (spec) {
        const specCurRate = spec.currency.toUpperCase() === "UZS" ? 1 : input.rates[spec.currency.toUpperCase()] ?? (spec.currency.toUpperCase() === currency ? rate : undefined);
        const qty = /kg/i.test(spec.per) ? item.net_weight_kg ?? 0 : item.quantity ?? 0;
        if (specCurRate && qty) {
          const specificAmount = round2(spec.amount * qty * specCurRate);
          if (specificAmount > duty) {
            duty = specificAmount;
            dutyLabel = `${spec.amount} ${spec.currency}/${spec.per}`;
          } else {
            dutyLabel = `${dutyPct}% (≥ ${spec.amount} ${spec.currency}/${spec.per})`;
          }
        } else {
          notes.push(`Item ${item.line_no}: specific duty ${spec.amount} ${spec.currency}/${spec.per} could not be applied (missing rate or quantity).`);
        }
      }
      if (origin === "preferential" && ovr == null) {
        duty = 0;
        dutyLabel = "0% (preferential origin)";
      } else if (origin === "non_mfn" && ovr == null) {
        duty = round2(duty * settings.non_mfn_multiplier);
        dutyLabel = `${dutyLabel} ×${settings.non_mfn_multiplier} (non-MFN)`;
      }

      const exOvr = overrides.excise_rates?.[item.line_no];
      const excisePct = exOvr ?? tar?.entry.excise_pct ?? cls?.excise_rate_pct ?? 0;
      const exciseVerified = exOvr != null || tar?.entry.excise_pct != null;
      const excise = round2(cv * (excisePct / 100));
      const vatBase = round2(cv + duty + excise);
      const vat = round2(vatBase * vatRate);

      lines.push({
        code: PAYMENT_CODES.duty.value,
        name: "Import customs duty",
        base_uzs: cv,
        rate_label: dutyLabel,
        amount_uzs: duty,
        verified: dutyVerified,
        method: method(PAYMENT_CODES.duty.value),
        source: dutySource,
      });
      if (excisePct > 0 || exOvr != null) {
        lines.push({
          code: PAYMENT_CODES.excise.value,
          name: "Excise tax",
          base_uzs: cv,
          rate_label: `${excisePct}%`,
          amount_uzs: excise,
          verified: exciseVerified,
          method: method(PAYMENT_CODES.excise.value),
          source: exOvr != null ? "declarant" : tar?.entry.excise_pct != null ? `tariff table (${tar.entry.code})` : "AI estimate",
        });
      }
      lines.push({
        code: PAYMENT_CODES.vat.value,
        name: "VAT",
        base_uzs: vatBase,
        rate_label: `${settings.vat_rate_pct}%`,
        amount_uzs: vat,
        verified: true,
        method: method(PAYMENT_CODES.vat.value),
        source: "Tax Code standard rate",
      });
    }

    return {
      line_no: item.line_no,
      invoice_value: item.total_price,
      freight_alloc: round2(freightAlloc),
      insurance_alloc: round2(insAlloc),
      customs_value_uzs: cv,
      statistical_value_usd: usdRate ? round2(cv / usdRate) : null,
      lines,
      total_uzs: round2(lines.reduce((s, l) => s + l.amount_uzs, 0)),
    };
  });
  if (isExport && result.every((r) => r.lines.length === 0)) notes.push("No export duty applied (0%). Exports are VAT-free at the border.");

  // ---- Clearance fee, once per declaration ---------------------------------
  const totalCv = round2(result.reduce((s, r) => s + r.customs_value_uzs, 0));
  const totalCvUsd = usdRate ? round2(totalCv / usdRate) : null;
  if (totalCvUsd == null && settings.fee_mode === "tiered") notes.push("USD rate missing: the clearance fee band could not be checked.");
  const f = feeForDeclaration(totalCvUsd, totalCv, settings, {
    isCorrection: !!input.isCorrection,
    preliminary: !!overrides.preliminary,
    transit: !!overrides.transit_processing,
  });
  const fee: PaymentLine = {
    code: f.code,
    name: f.name,
    base_uzs: totalCv,
    rate_label: f.label,
    amount_uzs: f.amount,
    verified: !!input.isCorrection || !!overrides.transit_processing || (settings.fee_mode === "tiered" && totalCvUsd != null),
    method: method(f.code),
    source: f.source,
  };
  const extra_fees: PaymentLine[] = [];
  if (overrides.after_hours) {
    const code = PAYMENT_CODES.fee_after_hours.value;
    extra_fees.push({
      code,
      name: "Clearance fee outside working hours",
      base_uzs: settings.brv_uzs,
      rate_label: `${settings.fee_after_hours_brv * 100}% BRV`,
      amount_uzs: round2(settings.fee_after_hours_brv * settings.brv_uzs),
      verified: true,
      method: method(code),
      source: `${FEE_SOURCE}, item 3a`,
    });
  }

  const totals: Record<string, number> = { [fee.code]: fee.amount_uzs };
  for (const x of extra_fees) totals[x.code] = round2((totals[x.code] ?? 0) + x.amount_uzs);
  for (const r of result) for (const l of r.lines) totals[l.code] = round2((totals[l.code] ?? 0) + l.amount_uzs);
  const grand = round2(Object.values(totals).reduce((s, v) => s + v, 0));

  return {
    currency,
    exchange_rate: rate,
    usd_rate: usdRate,
    rate_date: overrides.rate_date ?? input.rateDate,
    rate_source: rateSource,
    items: result,
    fee,
    extra_fees,
    total_cv_usd: totalCvUsd,
    origin_treatment: origin,
    totals,
    grand_total_uzs: grand,
    notes,
  };
}
