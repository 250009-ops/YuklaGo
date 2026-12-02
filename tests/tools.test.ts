import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePayments, feeForDeclaration, suggestOriginTreatment } from "../src/main/tools/payments";
import { parseTariffCsv } from "../src/main/tools/tariff";
import { diffDeclarations, paymentDifference } from "../src/main/tools/ktd";
import { buildDeclaration } from "../src/main/tools/declaration";
import { validateDeclaration, buildChecklist } from "../src/main/tools/validate";
import { buildGtdXml, parseGtdNumber, splitIdn } from "../src/main/tools/gtdxml";
import { GTDXML_SPEC } from "../src/main/tools/gtdxml-spec";
import { DEMO_CLASSIFICATION, DEMO_DRAFTER, DEMO_SHIPMENT } from "../src/main/demo";
import { DEFAULT_SETTINGS } from "../src/main/store";

const settings = { ...DEFAULT_SETTINGS, has_api_key: false };
const calc = (overrides = {}) =>
  calculatePayments({ shipment: DEMO_SHIPMENT, classification: DEMO_CLASSIFICATION, overrides, settings, rates: { UZS: 1, USD: 12000 }, rateDate: "2026-12-01", rateSource: "test" });

test("customs value adds FCA freight allocated by gross weight", () => {
  const p = calc();
  // freight 2900 USD, gross 1560/4380 for item 1
  const it1 = p.items[0];
  assert.equal(it1.freight_alloc, Math.round((2900 * 1560) / 4380 * 100) / 100);
  const totalCv = p.items.reduce((s, i) => s + i.customs_value_uzs, 0);
  assert.ok(Math.abs(totalCv - (30400 + 2900) * 12000) < 1);
});

test("duty, VAT 12% on (CV + duty + excise)", () => {
  const p = calc();
  const it = p.items[2]; // hair dryer 10%
  const duty = it.lines.find((l) => l.code === "20")!;
  const vat = it.lines.find((l) => l.code === "29")!;
  assert.equal(duty.amount_uzs, Math.round(it.customs_value_uzs * 0.1 * 100) / 100);
  assert.equal(vat.base_uzs, Math.round((it.customs_value_uzs + duty.amount_uzs) * 100) / 100);
  assert.equal(vat.amount_uzs, Math.round(vat.base_uzs * 0.12 * 100) / 100);
  assert.equal(duty.verified, false);
});

test("confirmed override marks duty verified and changes amount", () => {
  const p = calc({ duty_rates: { 3: 5 } });
  const duty = p.items[2].lines.find((l) => l.code === "20")!;
  assert.equal(duty.verified, true);
  assert.equal(duty.rate_label, "5%");
});

test("specific duty wins when higher", () => {
  const cls = DEMO_CLASSIFICATION.map((c) => (c.line_no === 3 ? { ...c, duty_specific: { amount: 20, currency: "USD", per: "kg" } } : c));
  const p = calculatePayments({ shipment: DEMO_SHIPMENT, classification: cls, overrides: {}, settings, rates: { UZS: 1, USD: 12000 }, rateDate: null, rateSource: "t" });
  const duty = p.items[2].lines.find((l) => l.code === "20")!;
  assert.equal(duty.amount_uzs, 20 * 650 * 12000);
});

test("missing exchange rate throws a clear error", () => {
  assert.throws(() => calculatePayments({ shipment: DEMO_SHIPMENT, classification: [], overrides: {}, settings, rates: { UZS: 1 }, rateDate: null, rateSource: "" }), /exchange rate/);
});

test("PKM 55 fee bands by USD customs value, BRV 440,000", () => {
  assert.equal(settings.brv_uzs, 440000);
  // demo: 30,400 + 2,900 freight = 33,300 USD -> 2.5 BRV band
  const p = calc();
  assert.equal(p.total_cv_usd, 33300);
  assert.equal(p.fee.amount_uzs, 2.5 * 440000);
  assert.equal(p.fee.code, "10");
  assert.equal(p.fee.verified, true);
  const small = calculatePayments({ shipment: { ...DEMO_SHIPMENT, items: [{ ...DEMO_SHIPMENT.items[0], total_price: 1 }] }, classification: [], overrides: {}, settings, rates: { UZS: 1, USD: 100 }, rateDate: null, rateSource: "" });
  assert.equal(small.fee.amount_uzs, 440000);
  const big = feeForDeclaration(1_500_000, 0, settings, { isCorrection: false, afterHours: false, preliminary: false });
  assert.equal(big.amount, 25 * 440000);
  const edge = feeForDeclaration(10_000, 0, settings, { isCorrection: false, afterHours: false, preliminary: false });
  assert.equal(edge.amount, 440000);
});

test("special fees: KTD 25% BRV code 43, after hours separate code 12, preliminary −20%, transit code 11", () => {
  const k = feeForDeclaration(50_000, 0, settings, { isCorrection: true, preliminary: false });
  assert.equal(k.amount, 110000);
  assert.equal(k.code, "43");
  const pre = feeForDeclaration(50_000, 0, settings, { isCorrection: false, preliminary: true });
  assert.equal(pre.amount, 4 * 440000 * 0.8);
  assert.equal(pre.code, "10");
  const tr = feeForDeclaration(50_000, 0, settings, { isCorrection: false, preliminary: false, transit: true });
  assert.equal(tr.code, "11");
  assert.equal(tr.amount, 110000);
  const p = calc({ after_hours: true });
  assert.equal(p.extra_fees.length, 1);
  assert.equal(p.extra_fees[0].code, "12");
  assert.equal(p.extra_fees[0].amount_uzs, 110000);
  assert.equal(p.totals["12"], 110000);
  assert.equal(p.totals["10"], 2.5 * 440000);
});

test("tariff CSV accepts tn_ved_code / duty_rate_pct / excise_rate headers", () => {
  const { entries, errors } = parseTariffCsv("tn_ved_code,duty_rate_pct,excise_rate,vat_rate_pct,effective_date\n8516710000,10,,12,2026-01-01\n12,5,,,\n");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].duty_pct, 10);
  assert.match(entries[0].note, /effective 2026-01-01/);
  assert.equal(errors.length, 1);
});

test("payment method defaults to БН and can be overridden", () => {
  const p = calc({ payment_methods: { "29": "ОП", "20": "КТ" } });
  assert.equal(p.items[0].lines.find((l) => l.code === "20")!.method, "КТ");
  assert.equal(p.items[0].lines.find((l) => l.code === "27")?.method ?? "БН", "БН");
  assert.equal(p.items[0].lines.find((l) => l.code === "29")!.method, "ОП");
});

test("tariff table rates beat AI estimates and count as verified", () => {
  const tariff = parseTariffCsv("hs_code;duty_pct;excise_pct\n8516;7;\n8516310000;3;\n").entries;
  const p = calculatePayments({ shipment: DEMO_SHIPMENT, classification: DEMO_CLASSIFICATION, overrides: {}, settings, rates: { UZS: 1, USD: 12000 }, rateDate: null, rateSource: "t", tariff });
  const d1 = p.items[0].lines.find((l) => l.code === "20")!; // 8516710000 -> heading row 8516
  const d3 = p.items[2].lines.find((l) => l.code === "20")!; // exact row
  assert.equal(d1.rate_label, "7%");
  assert.equal(d1.verified, true);
  assert.equal(d3.rate_label, "3%");
  assert.equal(p.items[1].lines.find((l) => l.code === "20")!.verified, false); // 9405 not in table
});

test("origin: preferential 0% with CIS certificate, non-MFN doubles duty", () => {
  const pref = calc({ origin_treatment: "preferential" });
  assert.equal(pref.items[0].lines.find((l) => l.code === "20")!.amount_uzs, 0);
  const base = calc();
  const non = calc({ origin_treatment: "non_mfn" });
  assert.equal(non.items[2].lines.find((l) => l.code === "20")!.amount_uzs, base.items[2].lines.find((l) => l.code === "20")!.amount_uzs * 2);
  const s = structuredClone(DEMO_SHIPMENT);
  s.items.forEach((i) => (i.origin_country = "KZ"));
  s.documents.push({ file_name: "st1.pdf", doc_type: "certificate_of_origin", number: "ST-1 123", date: null, summary: "" });
  assert.equal(suggestOriginTreatment(s), "preferential");
});

test("DAP Tashkent: carriage inside Uzbekistan is deducted, not double-counted", () => {
  const s = structuredClone(DEMO_SHIPMENT);
  s.invoice.incoterms = "DAP";
  s.invoice.incoterms_place = "Tashkent";
  s.transport.freight_cost = null;
  s.transport.freight_after_border = 300;
  const p = calculatePayments({ shipment: s, classification: DEMO_CLASSIFICATION, overrides: {}, settings, rates: { UZS: 1, USD: 12000 }, rateDate: null, rateSource: "" });
  assert.ok(Math.abs(p.items.reduce((a, i) => a + i.customs_value_uzs, 0) - (30400 - 300) * 12000) < 1);
});

test("EX-10: roles swap, no VAT, fee only", () => {
  const s = structuredClone(DEMO_SHIPMENT);
  [s.seller, s.buyer] = [s.buyer, s.seller];
  s.invoice.incoterms = "FCA";
  const p = calculatePayments({ shipment: s, classification: DEMO_CLASSIFICATION, overrides: {}, settings, rates: { UZS: 1, USD: 12000 }, rateDate: null, rateSource: "", regime: "EX10" });
  assert.ok(p.items.every((i) => i.lines.length === 0));
  assert.deepEqual(Object.keys(p.totals), ["10"]);
  const d = buildDeclaration({ shipment: s, classification: DEMO_CLASSIFICATION, payments: p, drafter: null, overrides: {}, broker: settings.broker, client: null, defaultPost: "", reference: "R", regime: "EX10" });
  assert.equal(d.boxes["1"], "ЭК 10");
  assert.match(d.boxes["2"], /STIR 305123456/);
  assert.match(d.boxes["17"], /^CN/);
  assert.equal(d.items[0].box37_procedure, "1000");
  const issues = validateDeclaration(d, s, DEMO_CLASSIFICATION, p);
  assert.ok(!issues.some((i) => /STIR/.test(i.message)));
  assert.equal(buildChecklist(s, DEMO_CLASSIFICATION, "EX10")[1].label, "Export contract registered in E-Contract (IDN)");
});

test("KTD: diff and payment difference", () => {
  const p1 = calc();
  const d1 = buildDeclaration({ shipment: DEMO_SHIPMENT, classification: DEMO_CLASSIFICATION, payments: p1, drafter: DEMO_DRAFTER, overrides: {}, broker: settings.broker, client: null, defaultPost: "", reference: "R" });
  const s2 = structuredClone(DEMO_SHIPMENT);
  s2.items[1].net_weight_kg = 1700;
  const p2 = calculatePayments({ shipment: s2, classification: DEMO_CLASSIFICATION, overrides: { duty_rates: { 2: 10 } }, settings, rates: { UZS: 1, USD: 12000 }, rateDate: null, rateSource: "", isCorrection: true });
  const d2 = buildDeclaration({ shipment: s2, classification: DEMO_CLASSIFICATION, payments: p2, drafter: DEMO_DRAFTER, overrides: {}, broker: settings.broker, client: null, defaultPost: "", reference: "R2" });
  const diff = diffDeclarations(d1, d2);
  assert.ok(diff.some((x) => x.item === 2 && x.box === "38" && x.after === "1700.00"));
  assert.ok(diff.some((x) => x.item === 2 && x.box === "47"));
  const pd = paymentDifference(p1, p2);
  assert.ok(pd["20"] < 0 && pd["29"] < 0, "lower duty gives a refund/offset");
  assert.equal(p2.fee.code, "43");
  const { xml, check } = buildGtdXml({ declaration: d2, payments: p2, shipment: s2, overrides: { ktd_change_code: "01" }, broker: settings.broker, client: null, regime: "IM40", post: "26001", ktd: { original: "26001/01.12.2026/0001234", reason: "weight", diff, paymentDiff: pd }, today: "2026-12-02" });
  assert.match(xml, /<KTDXML>\n  <T1>/);
  assert.match(xml, /<P19T1>26001<\/P19T1>/);
  assert.match(xml, /<P20T1>01\.12\.2026<\/P20T1>/);
  assert.match(xml, /<P21T1>0001234<\/P21T1>/);
  assert.match(xml, /<T40>\s*<P3T40>38<\/P3T40>\s*<P4T40>2<\/P4T40>/);
  assert.match(xml, /<T3>\s*<P3T3>43<\/P3T3>\s*<P4T3>110000\.00<\/P4T3>\s*<\/T3>/, "KTD Box B holds only the code 43 fee");
  assert.equal((xml.match(/<T3>/g) ?? []).length, 1);
  assert.equal((xml.match(/<T2>/g) ?? []).length, 1, "only the changed item 2 is in the KTD");
  assert.match(xml, /<P8T2>2<\/P8T2>\s*<P220T2>1<\/P220T2>/);
  assert.match(xml, /<P17T1>1<\/P17T1>/);
  assert.ok(!/<P3T4>43<\/P3T4>/.test(xml), "fee is not repeated in T4");
  assert.match(xml, /<P230T1>01<\/P230T1>/);
  assert.ok(check.missing.some((m) => m.el === "P231T1"), "payment effect code is required in a KTD");
  assert.ok(!/<P115T1>/.test(xml), "P115T1 is forbidden in a KTD");
  assert.deepEqual(parseGtdNumber("26001/01.12.2026/0001234"), { post: "26001", date: "2026-12-01", number: "0001234" });
});

test("declaration, validation and XML on demo data", () => {
  const p = calc();
  const d = buildDeclaration({ shipment: DEMO_SHIPMENT, classification: DEMO_CLASSIFICATION, payments: p, drafter: DEMO_DRAFTER, overrides: {}, broker: settings.broker, client: null, defaultPost: "", reference: "YLG-TEST" });
  assert.equal(d.items.length, 3);
  assert.equal(d.boxes["1"], "ИМ 40");
  assert.match(d.boxes["8"], /STIR 305123456/);
  assert.equal(d.items[0].box34_origin, "156");
  const issues = validateDeclaration(d, DEMO_SHIPMENT, DEMO_CLASSIFICATION, p);
  assert.ok(issues.some((i) => i.box === "29" && i.severity === "error"), "empty customs post is an error");
  assert.ok(issues.some((i) => i.box === "14"), "empty broker is flagged");
  assert.ok(!issues.some((i) => /IDN/.test(i.message)), "IDN present");
  const broker = { ...settings.broker, company_name: "Broker MChJ", stir: "301234567", declarant_name: "A. Karimov", declarant_pinfl: "31234567890123", city: "Tashkent", address: "Tashkent, Chilonzor 1" };
  const { xml, check } = buildGtdXml({ declaration: d, payments: p, shipment: DEMO_SHIPMENT, overrides: { arrival_date: "2026-11-30", declarant_seq_no: "000123" }, broker, client: null, regime: "IM40", post: "26001", today: "2026-12-02" });
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<GTDXML>\n  <T1>\n    <P3T1>ИМ<\/P3T1>\n    <P4T1>40<\/P4T1>/);
  assert.match(xml, /<P9T2>8516710000<\/P9T2>/);
  assert.match(xml, /<P10T2>156<\/P10T2>/);
  assert.match(xml, /<P57T1>840<\/P57T1>/);
  assert.match(xml, /<P45T1>КИТАЙ<\/P45T1>/);
  assert.match(xml, /<P9T7>Картонная коробка<\/P9T7>/);
  assert.match(xml, /<P15T1>1<\/P15T1>/, "P15T1 counts additional sheets: 3 items = 1 extra sheet");
  for (const t9 of xml.match(/<T9>[\s\S]*?<\/T9>/g) ?? []) assert.match(t9, /<P4T9>\d{3}<\/P4T9>/, "every T9 has P4T9");
  assert.match(xml, /<P96T1>305123456<\/P96T1>\s*<P97T1>26<\/P97T1>\s*<P98T1>1<\/P98T1>\s*<P99T1>00187<\/P99T1>/, "IDN split into Box C");
  assert.match(xml, /<P116T1>200123456<\/P116T1>/);
  assert.ok(!check.too_long.some((m) => m.el.startsWith("P9") || m.el === "P116T1"));
  assert.equal(splitIdn("2001234563051234562610018"), null, "25 digits is rejected");
  assert.match(xml, /<P104T1>30\.11\.2026<\/P104T1>/);
  assert.equal((xml.match(/<T2>/g) ?? []).length, 3);
  assert.equal((xml.match(/<P3T4>10<\/P3T4>/g) ?? []).length, 1, "fee only under item 1");
  // order follows the spec: P3T2 before P4T2, T4 after the item fields
  const i2 = xml.indexOf("<T2>");
  assert.ok(xml.indexOf("<P3T2>", i2) < xml.indexOf("<P4T2>", i2) && xml.indexOf("<P36T2>", i2) < xml.indexOf("<T4>", i2));
  assert.ok(!check.missing.some((m) => ["P3T1", "P6T1", "P22T1", "P41T1", "P86T1", "P209T1", "P104T1"].includes(m.el)), JSON.stringify(check.missing));
  assert.ok(check.missing.some((m) => m.el === "P2T1"), "blank number cannot be known");
  assert.equal(d.boxes["24"], "01", "Box 24 default is the 2-digit Annex 9 code");
  assert.match(xml, /<P61T1>01<\/P61T1>/);
  assert.ok(!check.too_long.some((m) => m.el === "P61T1"));
  assert.match(xml, /<P4T9>220<\/P4T9>\s*<P6T9>ИНВ<\/P6T9>/, "invoice gets Annex 12 row 220");
  assert.match(xml, /<P4T9>301<\/P4T9>\s*<P6T9>КНТ<\/P6T9>/, "contract gets row 301");
  assert.ok(check.assumptions.some((a) => /windows-1251/.test(a)));
  const cl = buildChecklist(DEMO_SHIPMENT, DEMO_CLASSIFICATION);
  assert.equal(cl.find((x) => x.id === "idn")!.status, "done");
});

test("validator catches net > gross, bad HS, missing IDN and contract overrun", () => {
  const s = structuredClone(DEMO_SHIPMENT);
  s.items[0].net_weight_kg = 9999;
  s.contract.idn = null;
  s.contract.total_amount = 1000;
  const cls = DEMO_CLASSIFICATION.map((c) => (c.line_no === 2 ? { ...c, hs_code: "94051" } : c));
  const p = calculatePayments({ shipment: s, classification: cls, overrides: {}, settings, rates: { UZS: 1, USD: 12000 }, rateDate: null, rateSource: "" });
  const d = buildDeclaration({ shipment: s, classification: cls, payments: p, drafter: null, overrides: {}, broker: settings.broker, client: null, defaultPost: "", reference: "R" });
  const msgs = validateDeclaration(d, s, cls, p).map((i) => i.message).join("\n");
  assert.match(msgs, /net weight 9999/);
  assert.match(msgs, /must have 10 digits/);
  assert.match(msgs, /No IDN/);
  assert.match(msgs, /exceeds contract amount/);
});

test("GTDXML spec table was parsed completely", () => {
  const els = (n: typeof GTDXML_SPEC): string[] => [n.el, ...(n.children ?? []).flatMap(els)];
  const all = els(GTDXML_SPEC);
  for (const e of ["P2T1", "P247T1", "T40", "T2", "P216T2", "T4", "P202T4", "T7", "T21", "T8", "T9", "P15T9", "T39", "T41", "P24T41", "T3", "T5", "T6", "T42"]) assert.ok(all.includes(e), e);
  const t2 = GTDXML_SPEC.children!.find((c) => c.el === "T2")!;
  assert.equal(t2.children!.find((c) => c.el === "P9T2")!.len, 10);
  assert.equal(GTDXML_SPEC.children!.find((c) => c.el === "P75T1")!.gtd, "[0]");
});

test("reference tables read from lex.uz", async () => {
  const r = await import("../src/main/knowledge/reference");
  assert.equal(r.BOX44_DOCS.length, 116);
  assert.deepEqual(r.BOX44_DOCS.find((x) => x.no === "220"), { no: "220", code: "ИНВ", name: "Инвойс (счет, счет-фактура) лица, заключившего контракт" });
  assert.equal(r.BOX44_DOCS.at(-1)!.no, "907");
  assert.equal(Object.keys(r.TRANSACTION_NATURE).length, 21);
  assert.deepEqual(Object.keys(r.KTD_CHANGE_CODES), ["01", "02", "03"]);
  assert.deepEqual(Object.keys(r.KTD_PAYMENT_EFFECT_CODES), ["01", "02", "03", "04"]);
});

test("IDN checks: year and holder INN against the contract", () => {
  const s = structuredClone(DEMO_SHIPMENT);
  s.contract.idn = "200123456999999999251" + "00187";
  const p = calculatePayments({ shipment: s, classification: DEMO_CLASSIFICATION, overrides: {}, settings, rates: { UZS: 1, USD: 12000 }, rateDate: null, rateSource: "" });
  const d = buildDeclaration({ shipment: s, classification: DEMO_CLASSIFICATION, payments: p, drafter: null, overrides: {}, broker: settings.broker, client: null, defaultPost: "", reference: "R" });
  const msgs = validateDeclaration(d, s, DEMO_CLASSIFICATION, p).map((i) => i.message).join("\n");
  assert.match(msgs, /IDN year "25" does not match the contract date 2026-09-15/);
  assert.match(msgs, /holder INN 999999999 differs from the importer STIR 305123456/);
  s.contract.idn = "2026-0915-305123456-00187";
  assert.match(validateDeclaration(d, s, DEMO_CLASSIFICATION, p).map((i) => i.message).join("\n"), /not a 26–27 digit number/);
});

// ---- ED1 agent guard (v0.4.0) ---------------------------------------------
import { agentMayOpen, clickBlockReason, fillBlockReason, isLocalHost } from "../src/main/portal/guard";
const el = (p: Partial<import("../src/main/portal/guard").ElementFacts>) => ({ tag: "button", type: "", text: "", value: "", title: "", ariaLabel: "", id: "", name: "", onclick: "", href: "", formAction: "", ancestorText: "", label: "", ...p });

test("guard refuses sign and submit controls in Uzbek, Russian and English", () => {
  for (const text of ["Подписать", "Имзолаш", "Imzolash", "ЭЦП билан имзолаш", "Отправить в таможню", "Yuborish", "Юбориш", "Submit", "Sign", "Подать декларацию", "Topshirish", "Зарегистрировать", "Ro‘yxatdan o‘tkazish"]) {
    assert.ok(clickBlockReason(el({ text })), text);
  }
  assert.ok(clickBlockReason(el({ onclick: "EIMZO.create_pkcs7(id)" })));
  assert.ok(clickBlockReason(el({ tag: "span", text: "OK", ancestorText: "Imzolash va yuborish" })));
  for (const text of ["Проверить", "Текшириш", "Tekshirish", "Сохранить", "Saqlash", "Загрузить XML", "Юклаш", "Yangi deklaratsiya", "Далее"]) {
    assert.equal(clickBlockReason(el({ text })), null, text);
  }
});

test("guard refuses password and PIN fields, allows declaration fields", () => {
  assert.ok(fillBlockReason(el({ tag: "input", type: "password" })));
  assert.ok(fillBlockReason(el({ tag: "input", type: "text", label: "PIN-код" })));
  assert.ok(fillBlockReason(el({ tag: "input", type: "text", name: "parol" })));
  assert.equal(fillBlockReason(el({ tag: "input", type: "text", name: "P31T3", label: "Грузовые места и описание товаров" })), null);
});

test("guard: E-IMZO is local, the agent may only open ed1.customs.uz", () => {
  assert.ok(isLocalHost("wss://127.0.0.1:64443/service/cryptapi"));
  assert.ok(isLocalHost("ws://localhost:64646/"));
  assert.ok(!isLocalHost("https://ed1.customs.uz/"));
  assert.ok(agentMayOpen("https://ed1.customs.uz/declarations"));
  assert.ok(!agentMayOpen("http://ed1.customs.uz/"));
  assert.ok(!agentMayOpen("https://ed1.customs.uz.evil.com/"));
  assert.ok(!agentMayOpen("https://cargo.customs.uz/"));
});
