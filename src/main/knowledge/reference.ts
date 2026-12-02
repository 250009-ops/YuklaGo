// Reference data used by the deterministic tools.
// Every value that has not been checked against the current text of
// Instruction #2773 (Lex.uz) or customs.uz is marked `verified: false`
// so the UI can flag it to the declarant.

export interface RefValue<T> {
  value: T;
  verified: boolean;
  source: string;
}

export const SOURCES = {
  customsCode: "https://lex.uz/docs/-2876354",
  instruction2773: "https://lex.uz/docs/2924953",
  pkm55: "https://lex.uz/docs/-7357270",
  decreeUp115: "https://lex.uz/uz/docs/8283680",
  amendment2773_15: "https://www.lex.uz/uz/docs/8344988",
  amendment2773_12: "https://lex.uz/uz/docs/-7597263",
  amendment2773_11: "https://www.lex.uz/uz/docs/-7467403",
  customsPayments: "https://customs.uz/en/page/bozhhona-tolovlari",
  econtract: "https://contract.customs.uz/",
  ed1: "https://ed1.customs.uz/",
  singleWindow: "https://singlewindow.uz/",
  atbTnved: "https://atb.uz/tn-ved-2/tn-ved/",
  azmaCalc: "https://azma.uz/ru/tools/calculator-customs",
  buxgalterEcontract:
    "https://buxgalter.uz/publish/doc/text208526_kak_zaregistrirovat_ved-kontrakt_v_uzbekistane",
  cbuRates: "https://cbu.uz/uz/arkhiv-kursov-valyut/",
} as const;

// Box 47 payment type codes: Instruction #2773, Annex 13 "Classifier of
// customs payments" (codes as amended by SCC resolution 01-02/15-35,
// reg. 2773-6; confirmed by the broker 2026-12-02). The Annex 13 table was
// identified on lex.uz but its rows were not quoted verbatim.
const ANNEX13 = "Instruction 2773, Annex 13";
export const PAYMENT_CODES: Record<string, RefValue<string>> = {
  fee: { value: "10", verified: true, source: ANNEX13 },
  fee_transit: { value: "11", verified: true, source: ANNEX13 },
  fee_after_hours: { value: "12", verified: true, source: ANNEX13 },
  duty: { value: "20", verified: true, source: ANNEX13 },
  export_duty: { value: "25", verified: true, source: ANNEX13 },
  excise: { value: "27", verified: true, source: ANNEX13 },
  export_excise: { value: "28", verified: true, source: ANNEX13 },
  vat: { value: "29", verified: true, source: ANNEX13 },
  ktd_fee: { value: "43", verified: true, source: ANNEX13 },
  recycling: { value: "79", verified: true, source: ANNEX13 },
};

export const PAYMENT_CODE_NAMES: Record<string, string> = {
  "10": "Customs clearance fee",
  "11": "Clearance fee, processing / transit",
  "12": "Clearance fee outside working hours",
  "20": "Import customs duty",
  "25": "Export customs duty",
  "27": "Excise tax, imported goods",
  "28": "Excise tax, exported goods",
  "29": "Value added tax",
  "43": "Fee for amending the GTD (KTD)",
  "79": "Recycling fee",
};

// Box 47 column "СП" (payment method). List from the broker (2026-12-02);
// not found in the readable text of Instruction 2773, so still marked
// broker-confirmed in the UI. РП kept for drafts made before v0.3.
export const PAYMENT_METHODS = {
  "БН": "Cashless bank transfer",
  "КТ": "Cash payment",
  "УН": "Conditional assessment",
  "ОО": "Exempt / not payable",
  "ОП": "Deferred / installment",
  "РП": "Installments (legacy)",
} as const;

export const BRV_REF = { amount: 440_000, effective: "2026-09-01", source: "Decree УП-115 of 23.06.2026, cl. II.3(б)(ii)", url: "https://lex.uz/uz/docs/8283680" };

// Customs clearance fee bands: Cabinet of Ministers Resolution No. 55 of
// 31.01.2025, Annex 1 item 1a (checked on lex.uz 2026-12-02, version with
// amendments to 21.07.2026). Amounts in BRV (BHM).
export const FEE_TIERS_PKM55: { up_to_usd: number | null; brv: number }[] = [
  { up_to_usd: 10_000, brv: 1 },
  { up_to_usd: 20_000, brv: 1.5 },
  { up_to_usd: 40_000, brv: 2.5 },
  { up_to_usd: 60_000, brv: 4 },
  { up_to_usd: 100_000, brv: 7 },
  { up_to_usd: 200_000, brv: 10 },
  { up_to_usd: 500_000, brv: 15 },
  { up_to_usd: 1_000_000, brv: 20 },
  { up_to_usd: null, brv: 25 },
];
export const FEE_SOURCE = "PKM No. 55 of 31.01.2025, Annex 1 (lex.uz/docs/-7357270)";

// CIS free trade area (2011 Treaty) members, for preferential origin with an
// ST-1 certificate. Broker guidance: ST-1 -> 0% duty. Confirm per shipment.
export const CIS_FTA = ["RU", "BY", "KZ", "KG", "AM", "MD", "UA", "TJ"];

// Box 25/26 transport mode codes (CIS-common classifier).
export const TRANSPORT_CODES: Record<string, string> = {
  sea: "10",
  rail: "20",
  road: "30",
  air: "40",
  post: "50",
  multimodal: "30",
  unknown: "",
};

export const IM40_PROCEDURE: RefValue<string> = {
  value: "4000",
  verified: false,
  source: SOURCES.instruction2773,
};

export const EX10_PROCEDURE: RefValue<string> = {
  value: "1000",
  verified: false,
  source: SOURCES.instruction2773,
};

export const DEFAULT_TRANSACTION_NATURE: RefValue<string> = {
  value: "01",
  verified: false,
  source: SOURCES.amendment2773_11,
};

// Box 24, Classifier of transaction nature, Annex 9 to Instruction 2773 as replaced by Order 2773-11 of
// 07.04.2025 (lex.uz/docs/-7467403, Annex 1 of the order). Read on lex.uz on 02.12.2026; names translated.
// Two digits, matching P61T1 (length 2) in the customs XML spec.
export const TRANSACTION_NATURE: Record<string, string> = {
  "01": "Trade with settlement in UZS or foreign currency (except 02–13)",
  "02": "Operations through exchange trading",
  "03": "Consignment operations",
  "04": "Centralized operations",
  "05": "Barter operations",
  "06": "Leasing operations",
  "07": "Import into customs warehouse, free warehouse or FTZ for later sale abroad",
  "08": "Re-export of goods placed in customs/free warehouse or FTZ for sale abroad",
  "09": "Processing (service) on a foreign customer's order, or abroad on a resident's order",
  "10": "Processing without a foreign customer",
  "11": "Transfer of goods processed in the customs territory for further processing (cooperation)",
  "12": "Trade not settled through commercial banks",
  "13": "Other trade operations",
  "81": "Gratuitous aid and/or sponsorship (non-trade)",
  "82": "Technical assistance",
  "84": "Gifts",
  "85": "Samples and/or tests",
  "86": "Foreign state grants",
  "87": "Humanitarian aid",
  "88": "Contribution to charter capital",
  "89": "Other non-trade operations without settlement",
};
export const TRANSACTION_NATURE_SOURCE = "Instruction 2773, Annex 9 (Order 2773-11 of 07.04.2025), lex.uz/docs/-7467403";

// Box 44 document classifier, Annex 12 to Instruction 2773 as replaced by Order 2773-9 of 14.07.2023
// (lex.uz/ru/docs/6535498, Annex 2 of the order). All 116 rows, read on lex.uz on 02.12.2026.
// Box 44 number (3 digits) goes to XML P4T9, the letter code to P6T9 (spec: "Цифровой код" / "Буквенный код").
export const BOX44_SOURCE = "Instruction 2773, Annex 12 (Order 2773-9 of 14.07.2023), lex.uz/ru/docs/6535498";
export const BOX44_DOCS: { no: string; code: string; name: string }[] = [
  { no: "101", code: "ЛИЦЕНЗИЯ", name: "Лицензия" },
  { no: "201", code: "КРГ", name: "Карго манифест" },
  { no: "202", code: "СМР", name: "CMR" },
  { no: "203", code: "КНСМ", name: "Коносамент" },
  { no: "204", code: "TIR", name: "ТИР-карнет" },
  { no: "205", code: "АВИА", name: "Авианакладная" },
  { no: "206", code: "НКПЧТ", name: "Почтовая накладная" },
  { no: "207", code: "СМГС", name: "Железнодорожная накладная в форме СМГС" },
  { no: "208", code: "ТТН", name: "Товарно-транспортная накладная" },
  { no: "209", code: "ПТС", name: "Паспорт технического средства" },
  { no: "220", code: "ИНВ", name: "Инвойс (счет, счет-фактура) лица, заключившего контракт" },
  { no: "221", code: "ИНВПРФ", name: "Проформа-инвойс, счет-проформа лица, заключившего контракт" },
  { no: "222", code: "УПЛИСТ", name: "Упаковочный лист" },
  { no: "223", code: "ИНВ_ОТ", name: "Инвойс (счет, счет-фактура, альтернативный документ) отправителя или иного связанного лица" },
  { no: "301", code: "КНТ", name: "Контракт (договор, соглашение)" },
  { no: "302", code: "ДОП", name: "Дополнительное соглашение к контракту (договору, соглашению)" },
  { no: "303", code: "ДГАРНД", name: "Договор аренды при временном ввозе или временном вывозе товаров" },
  { no: "304", code: "СПРРС", name: "Справка о расчетах (при экспорте)" },
  { no: "305", code: "КНТ_ТР", name: "Контракт (договор, соглашение) на перевозку товаров с использованием транспортных услуг нерезидента" },
  { no: "306", code: "IDN_ТР", name: "Идентификационный номер контракта (договора, соглашения) в Единой электронной информационной системе внешнеторговых операций во исполнение которого заключен на перевозку товаров с использованием транспортных услуг нерезидента" },
  { no: "402", code: "АКТЭКСП", name: "Акт экспертизы" },
  { no: "403", code: "ВЗРМ", name: "Разрешение Министерства внутренних дел Республики Узбекистан на ввоз взрывчатых материалов и средств взрывания" },
  { no: "404", code: "ВТРС", name: "Ветеринарный сертификат (свидетельство)" },
  { no: "405", code: "ВЧР", name: "Разрешение на ввоз высокочастотных средств" },
  { no: "406", code: "СЭЗ", name: "Санитарно-эпидемиологическое заключение" },
  { no: "407", code: "ГКЭ_РСТ", name: "Разрешение Министерство природных ресурсов Республики Узбекистан на ввоз и вывоз дикорастущих растений, их частей (за исключением разрешения CITES)" },
  { no: "408", code: "ГКЭ_ЖВТ", name: "Разрешение Министерство природных ресурсов Республики Узбекистан на ввоз и вывоз диких животных, а также их частей, продуктов жизнедеятельности, зоологических коллекций, трофеев и чучел (за исключением разрешения CITES)" },
  { no: "409", code: "CITES", name: "Разрешения на ввоз и вывоз образцов видов животных и растений, включенных в приложения I, II и III Конвенции о международной торговле видами дикой фауны и флоры, находящимися под угрозой исчезновения (CITES)" },
  { no: "410", code: "КРНР", name: "Карантинное разрешение" },
  { no: "411", code: "УЗЭКСП_ПЛ", name: "Заключение об отнесении ввозимого технологического оборудования и запасных частей к нему, а также компонентов, сырья и материалов к категории используемых в технологическом процессе при производстве локализуемой продукции" },
  { no: "412", code: "ССПН", name: "Сертификат собственных производственных нужд" },
  { no: "413", code: "ОРВ", name: "Разрешение на право ввоза или вывоза озоноразрущающих веществ и продукции, их содержащей." },
  { no: "414", code: "ПГХ", name: "Подтверждение гуманитарного характера груза" },
  { no: "415", code: "ПРФ", name: "Разрешение Министерства здравоохранения на ввоз лекарственных средств" },
  { no: "416", code: "ПСР", name: "Разрешение на ввоз психотропных и наркотических препаратов, прекурсоров" },
  { no: "417", code: "ССТ", name: "Сертификат соответствия" },
  { no: "418", code: "УЗСТ", name: "Письмо органа по сертификации о проведении сертификационных работ после полной сборки, наладки и испытаний технологического оборудования" },
  { no: "419", code: "ФТСС", name: "Фитосанитарный сертификат" },
  { no: "420", code: "ЭКО", name: "Экологический сертификат" },
  { no: "421", code: "ЗК_ТКСТ", name: "Заключение по договорам (контрактам) на поставку основных видов текстильного оборудования на предмет соответствия его современным технологическим требованиям и уровню мировых цен" },
  { no: "422", code: "ИЛАК", name: "Сертификаты соответствия или протоколы испытания, выданные органами по сертификации стран-членов Международной организации по аккредитации лабораторий (ILAC)" },
  { no: "423", code: "ИАФ", name: "Сертификаты соответствия или протоколы испытания, выданные органами по сертификации стран-членов Международного форума по аккредитации (IAF)" },
  { no: "424", code: "ОЭСР", name: "Сертификат соответствия, выданный аккредитованными органами стран-членов Организации экономического сотрудничества и развития" },
  { no: "425", code: "КУР", name: "Разрешение на ввоз или вывоз, транзит, приобретение, хранение, ношение, перевозку и реализацию гражданского и служебного оружия и боевых припасов к нему, коллекционирование и экспонирование оружия и боевых припасов к нему" },
  { no: "426", code: "ВТРР", name: "Ветеринарное разрешение" },
  { no: "427", code: "ЭНО", name: "Разрешение на экспорт объектов экспортного контроля" },
  { no: "428", code: "МБР", name: "Сертификат на право вывоза или временного вывоза культурных ценностей из Республики Узбекистан" },
  { no: "429", code: "ХХЮ", name: "Разрешение на транзит вооружения, военной техники и военного имущества, а также воинских контингентов через территорию Республики Узбекистан" },
  { no: "430", code: "ТКР", name: "Заключение о принадлежности к техническому содействию" },
  { no: "431", code: "БАД", name: "Разрешение на ввоз новых специально введенных биологически активных веществ" },
  { no: "432", code: "НПП", name: "Разрешение на ввоз новых пищевых добавок" },
  { no: "433", code: "ХБПП", name: "Разрешение на ввоз новых химикатов, биологических средств и материалов, полимеров и пластиков, парфюмерии и косметики." },
  { no: "434", code: "НППС", name: "Разрешение на право размещения наркотических средств, психотропных веществ и прекурсоров на закрытом таможенном складе" },
  { no: "435", code: "КУРГ", name: "Свидетельство о регистрации средств химизации и защиты растений" },
  { no: "436", code: "КИЗ", name: "Разрешение на средства криптографической защиты информации" },
  { no: "437", code: "СГТ", name: "Разрешение на транзит специальных грузов по территории Республики Узбекистан" },
  { no: "438", code: "ЮСМ", name: "Сертификат и декларация на оборудование, комплектующие части, сырье, средства измерения, химические реагенты, подъемные механизмы и транспортные средства, выданные из стран, имеющие высокую систему качества и контроля" },
  { no: "439", code: "ЭХКХ", name: "Заключение государственного органа в области экологии и охраны окружающей среды о возможности проведения уничтожения с указанием способа и места его проведения" },
  { no: "440", code: "АКД", name: "Акт карантинного досмотра" },
  { no: "502", code: "СвИПБЮЛ", name: "Свидетельство о государственной регистрации индивидуального предпринимателя без образования юридического лица" },
  { no: "503", code: "РегЦМЭП", name: "Свидетельство или заключение о регистрации контракта в ГУП «Центр комплексной экспертизы проектов и импортных контрактов» при Министерстве экономики и финансов Республики Узбекистан" },
  { no: "6XX", code: "", name: "Сведения о документах, подтверждающих наличие льгот по уплате таможенных платежей («XX» — двузначный код вида таможенного платежа)" },
  { no: "701", code: "СПТИМ", name: "Сертификат происхождения товара (при импорте)" },
  { no: "702", code: "СПТЭК", name: "Сертификат происхождения товара (при экспорте)" },
  { no: "703", code: "УПТ", name: "Удостоверение происхождения товаров, фактурной стоимостью до 5000 долларов США в товаросопроводительных документах" },
  { no: "801", code: "БГРН", name: "Гарантия банка" },
  { no: "802", code: "СТРХПЛ", name: "Страховой полис" },
  { no: "803", code: "ОБЗПРЧ", name: "Письменное обязательство поручителя о намерении обеспечить уплату таможенных платежей и процентов" },
  { no: "804", code: "ЭкГТД", name: "Экспортная ГТД" },
  { no: "805", code: "ИмГТД", name: "Импортная ГТД" },
  { no: "806", code: "ГрнСН", name: "Гарантийное письмо (о том, что ввозимый товар для собственных производственных нужд)" },
  { no: "807", code: "ДЗЛГ", name: "Договор залога" },
  { no: "808", code: "ДПР", name: "Договор перевозки (только для транзита)" },
  { no: "809", code: "ДХР", name: "Договор между лицом, помещающим товары на таможенный склад и владельцем таможенного склада" },
  { no: "810", code: "ДСВСК", name: "Договор между лицом, помещающим товары на свободный склад и владельцем свободного склада" },
  { no: "811", code: "ДОГ", name: "Другие договора" },
  { no: "812", code: "ПСТ", name: "Проверка расчета подтвержденной и (или) не подтвержденной стоимости ввозимого товара" },
  { no: "813", code: "ЭКСПЗК", name: "Экспертное заключение" },
  { no: "814", code: "ДЕФАКТ", name: "Дефектный акт" },
  { no: "815", code: "ССК", name: "Сертификат качества" },
  { no: "816", code: "ЗАЯВ74", name: "Заявление лица о размещении товаров в режиме таможенного склада в помещениях и (или) на открытых площадках, не имеющих статуса таможенного склада" },
  { no: "817", code: "АКТ75", name: "Акт передачи товаров, помещенных под таможенный режим отказа в пользу государства" },
  { no: "818", code: "АКТ76", name: "Акт уничтожения товаров" },
  { no: "819", code: "ЗАЯВСП", name: "Заявление справка о подтверждении товара собственного производства" },
  { no: "820", code: "АПИ", name: "Акт предотгрузочной инспекции" },
  { no: "834", code: "РАЗ51", name: "Разрешение таможенного органа на переработку товаров на таможенной территории" },
  { no: "835", code: "РАЗ61", name: "Разрешение таможенного органа на переработку товаров вне таможенной территории" },
  { no: "850", code: "НТЗ", name: "Протокол о нарушении таможенного законодательства" },
  { no: "851", code: "БССТ", name: "Номер и дата документа, являющегося основанием для таможенного оформления без сертификата соответствия" },
  { no: "852", code: "ГПДС", name: "Гарантийное письмо-обязательство о целевом использовании ввозимых товаров для производственных нужд, а также об осуществлении сертификации средств измерений в течение 2 месяцев со дня таможенного оформления" },
  { no: "854", code: "БВС", name: "Документ, являющегося основанием для таможенного оформления без ветеринарного сертификата (свидетельства)" },
  { no: "855", code: "БГС", name: "Документ, являющегося основанием для таможенного оформления без санитарно-эпидемиологического заключения (сертификат гигиена)" },
  { no: "856", code: "БЭС", name: "Документы, являющегося основанием для таможенного оформления без экологического сертификата" },
  { no: "857", code: "ЗМЭП", name: "Номер и дата положительного заключения ГУП «Центр комплексной экспертизы проектов и импортных контрактов» при Министерстве экономики и финансов Республики Узбекистан по итогам комплексной экспертизы перечня товаров, ввозимых (импортируемых) на территорию Республики Узбекистан с применением льгот по таможенным платежам, а также порядковый номер, количество и единица измерения декларируемого товара" },
  { no: "858", code: "РП", name: "Номер и дата решения Президента Республики Узбекистан, подтверждающего ввоз товаров в рамках инвестиционной программы" },
  { no: "859", code: "РПХ", name: "Номер и дата решения Правительства или хакимов областей, подтверждающего ввоз товаров в рамках инвестиционной программы" },
  { no: "860", code: "ПУГТК", name: "Номер и дата документа, предоставленного по решению таможенного органа об отсрочки или рассрочки уплаты таможенных платежей" },
  { no: "861", code: "ЗАМ", name: "Номер и дата заявки на приобретение акцизных марок для импортируемых в Республику Узбекистан табачных изделий и алкогольных напитков." },
  { no: "862", code: "ДК", name: "Предварительное решение по классификации товара" },
  { no: "863", code: "РЕФ", name: "Порядковый номер, выданный импортным лекарственным средствам в реестре предельных цен (ID номер)" },
  { no: "864", code: "ПУК", name: "Решение Министерства сельского хозяйства о вывозе семян хлопчатника и семян зерновых культур с колосом" },
  { no: "865", code: "ПСО", name: "Решение органа по сертификации по заявке импортера (для цементной продукции)" },
  { no: "867", code: "ТПОД", name: "Технический паспорт или документ изготовителя подтверждающий год выпуска технологического оборудования" },
  { no: "868", code: "ДХИР", name: "Документ, подтверждающий разрешение на ввоз товаров (работ, услуг) на основании государственных закупок" },
  { no: "869", code: "ПРТП", name: "Предварительное решение об определении суммы таможенных пошлин, подлежащих уплате в отношении товаров, ввозимых в Республику Узбекистан" },
  { no: "870", code: "ЗОСМ", name: "Регистрационный номер в таможенных органах электронного заявления декларанта о досмотре товаров" },
  { no: "871", code: "КХЭТ", name: "Номер электронного подтверждения карантинной службы о том, что продукция не включена в перечень продукции, находящейся под карантинным контролем" },
  { no: "872", code: "ДИПК", name: "Номер документа и срок его действия, подтверждающего аккредитацию дипломатических представительств и консульских учреждений в Министерстве иностранных дел Республики Узбекистан" },
  { no: "899", code: "ДРГДОК", name: "Другие документы" },
  { no: "901", code: "АТД", name: "Акт таможенного досмотра" },
  { no: "902", code: "З1М", name: "Заключение территориального управления Таможенного комитета по применению 1 метода определения таможенной стоимости" },
  { no: "903", code: "ЗРЦ", name: "Заключение территориальная управления Таможенного комитета по применению рыночной ценного на товары" },
  { no: "904", code: "МЕТОД", name: "Метод определения таможенной стоимости" },
  { no: "905", code: "ПХС", name: "Причины хранения товаров под таможенными режимами временного хранения и таможенного склада" },
  { no: "906", code: "КНТП", name: "Контракты с третьими лицами, связанными с поставкой оцениваемого товара" },
  { no: "907", code: "ГТДО", name: "В случаях реэкспорта в Республику Узбекистан оцениваемого товара, таможенная декларация, оформленная в таможенный режим «выпуск для свободного обращения»" }
];

// Regulation 3220 (10.02.2020, as amended by 3220-1 and 3313), item 85, KTD (БДТ) boxes.
// lex.uz/docs/4733026, read on 02.12.2026; translated from Uzbek.
export const KTD_SOURCE = "Regulation 3220, item 85 (lex.uz/docs/4733026)";
// Box 10, left part → XML P230T1
export const KTD_CHANGE_CODES: Record<string, string> = {
  "01": "Based on circumstances found by the customs authority",
  "02": "At the request of the declarant or declaring person",
  "03": "Based on results of checks by other bodies under the law",
};
// Box 10, right part → XML P231T1
export const KTD_PAYMENT_EFFECT_CODES: Record<string, string> = {
  "01": "Affects payments due only, not payment benefits",
  "02": "Affects payment benefits only, not payments due",
  "03": "Affects both payments due and benefits",
  "04": "Affects neither payments due nor benefits",
};
// Box A special codes (item 85.6): 60 item count or Box 32 changes, 61 split/merge of declarations, 62 only DTS data changes.
export const KTD_BOX_A_SPECIAL: Record<string, string> = {
  "60": "Number of items (Box 5) or Box 32 changes",
  "61": "Declaration split into several, or merged",
  "62": "Only the customs value declaration (DTS) changes",
};

// Country names in Russian, as written in Box 16 / P45T1.
export const COUNTRY_RU: Record<string, string> = {
  UZ: "УЗБЕКИСТАН", CN: "КИТАЙ", RU: "РОССИЯ", KZ: "КАЗАХСТАН", TR: "ТУРЦИЯ", DE: "ГЕРМАНИЯ", KR: "КОРЕЯ, РЕСПУБЛИКА",
  US: "СОЕДИНЕННЫЕ ШТАТЫ", IN: "ИНДИЯ", IT: "ИТАЛИЯ", FR: "ФРАНЦИЯ", GB: "СОЕДИНЕННОЕ КОРОЛЕВСТВО", JP: "ЯПОНИЯ",
  AE: "ОБЪЕДИНЕННЫЕ АРАБСКИЕ ЭМИРАТЫ", BY: "БЕЛАРУСЬ", KG: "КЫРГЫЗСТАН", TJ: "ТАДЖИКИСТАН", TM: "ТУРКМЕНИСТАН",
  AF: "АФГАНИСТАН", IR: "ИРАН", PL: "ПОЛЬША", UA: "УКРАИНА", NL: "НИДЕРЛАНДЫ", ES: "ИСПАНИЯ", CZ: "ЧЕХИЯ", LT: "ЛИТВА",
  LV: "ЛАТВИЯ", EE: "ЭСТОНИЯ", AZ: "АЗЕРБАЙДЖАН", GE: "ГРУЗИЯ", PK: "ПАКИСТАН", VN: "ВЬЕТНАМ", MY: "МАЛАЙЗИЯ",
  TH: "ТАИЛАНД", ID: "ИНДОНЕЗИЯ", SG: "СИНГАПУР", BR: "БРАЗИЛИЯ", CH: "ШВЕЙЦАРИЯ", AT: "АВСТРИЯ", BE: "БЕЛЬГИЯ",
  SE: "ШВЕЦИЯ", FI: "ФИНЛЯНДИЯ", HU: "ВЕНГРИЯ", SK: "СЛОВАКИЯ", RO: "РУМЫНИЯ", BG: "БОЛГАРИЯ", IL: "ИЗРАИЛЬ",
  SA: "САУДОВСКАЯ АРАВИЯ", EG: "ЕГИПЕТ",
};

// ISO 4217 numeric codes for common invoice currencies.
export const CURRENCIES: Record<string, string> = {
  USD: "840",
  EUR: "978",
  CNY: "156",
  RUB: "643",
  KZT: "398",
  TRY: "949",
  GBP: "826",
  JPY: "392",
  KRW: "410",
  AED: "784",
  CHF: "756",
  INR: "356",
  UZS: "860",
};

// ISO 3166-1 alpha-2 -> [numeric, English name]
export const COUNTRIES: Record<string, [string, string]> = {
  UZ: ["860", "Uzbekistan"],
  CN: ["156", "China"],
  RU: ["643", "Russia"],
  KZ: ["398", "Kazakhstan"],
  TR: ["792", "Turkey"],
  DE: ["276", "Germany"],
  KR: ["410", "South Korea"],
  US: ["840", "United States"],
  IN: ["356", "India"],
  IT: ["380", "Italy"],
  FR: ["250", "France"],
  GB: ["826", "United Kingdom"],
  JP: ["392", "Japan"],
  AE: ["784", "United Arab Emirates"],
  BY: ["112", "Belarus"],
  KG: ["417", "Kyrgyzstan"],
  TJ: ["762", "Tajikistan"],
  TM: ["795", "Turkmenistan"],
  AF: ["004", "Afghanistan"],
  IR: ["364", "Iran"],
  PL: ["616", "Poland"],
  UA: ["804", "Ukraine"],
  NL: ["528", "Netherlands"],
  ES: ["724", "Spain"],
  CZ: ["203", "Czechia"],
  LT: ["440", "Lithuania"],
  LV: ["428", "Latvia"],
  EE: ["233", "Estonia"],
  AZ: ["031", "Azerbaijan"],
  GE: ["268", "Georgia"],
  PK: ["586", "Pakistan"],
  VN: ["704", "Vietnam"],
  MY: ["458", "Malaysia"],
  TH: ["764", "Thailand"],
  ID: ["360", "Indonesia"],
  SG: ["702", "Singapore"],
  BR: ["076", "Brazil"],
  CH: ["756", "Switzerland"],
  AT: ["040", "Austria"],
  BE: ["056", "Belgium"],
  SE: ["752", "Sweden"],
  FI: ["246", "Finland"],
  HU: ["348", "Hungary"],
  SK: ["703", "Slovakia"],
  RO: ["642", "Romania"],
  BG: ["100", "Bulgaria"],
  IL: ["376", "Israel"],
  SA: ["682", "Saudi Arabia"],
  EG: ["818", "Egypt"],
};

// Incoterms 2020: does the invoice price already include transport to the
// Uzbek border? (Customs value = price + costs up to the place of entry.)
export const INCOTERMS: Record<string, { includesMainCarriage: boolean; includesInsurance: boolean }> = {
  EXW: { includesMainCarriage: false, includesInsurance: false },
  FCA: { includesMainCarriage: false, includesInsurance: false },
  FAS: { includesMainCarriage: false, includesInsurance: false },
  FOB: { includesMainCarriage: false, includesInsurance: false },
  CFR: { includesMainCarriage: true, includesInsurance: false },
  CPT: { includesMainCarriage: true, includesInsurance: false },
  CIF: { includesMainCarriage: true, includesInsurance: true },
  CIP: { includesMainCarriage: true, includesInsurance: true },
  DAP: { includesMainCarriage: true, includesInsurance: true },
  DPU: { includesMainCarriage: true, includesInsurance: true },
  DDP: { includesMainCarriage: true, includesInsurance: true },
};

// Short guide to the IM-40 boxes the app fills. Wording is a working summary,
// not the legal text: the authoritative rules are Instruction #2773.
export const BOX_GUIDE: Record<string, string> = {
  "1": "Declaration type: direction (IM import / EK export) and regime code, e.g. IM 40.",
  "2": "Sender / exporter: name and address of the foreign seller.",
  "3": "Forms: sheet number / total sheets.",
  "5": "Total number of items (goods lines) in the declaration.",
  "6": "Total number of packages.",
  "7": "Reference number (declarant's internal number).",
  "8": "Recipient / importer: name, address and STIR of the Uzbek company.",
  "9": "Person responsible for financial settlement (usually the importer, with STIR).",
  "11": "Trading country: country of the counterparty company.",
  "12": "Total customs value of all items, in UZS.",
  "14": "Declarant / customs broker: name, STIR, licence number.",
  "15": "Country of dispatch.",
  "17": "Country of destination (UZ for import).",
  "18": "Identification of the vehicle at departure/arrival.",
  "20": "Delivery terms: Incoterms code and place.",
  "21": "Active vehicle crossing the border.",
  "22": "Invoice currency and total invoiced amount.",
  "23": "Exchange rate of the Central Bank (CBU) on the date the declaration is accepted.",
  "24": "Nature of transaction (classifier, Appendix 9 as amended by #2773-11).",
  "25": "Mode of transport at the border.",
  "26": "Inland mode of transport.",
  "29": "Customs post of entry (Appendix 4 post codes, updated by #2773-12).",
  "30": "Location of goods (customs warehouse / temporary storage).",
  "31": "Packages and description of goods: marks, numbers, quantity, type of packages, trade description.",
  "32": "Item number.",
  "33": "Commodity code (10-digit TN VED of Uzbekistan).",
  "34": "Country of origin code.",
  "35": "Gross weight (kg).",
  "37": "Procedure code.",
  "38": "Net weight (kg).",
  "41": "Supplementary units of measure where the TN VED requires them.",
  "42": "Item price in invoice currency.",
  "43": "Customs valuation method (1 = transaction value of imported goods).",
  "44": "Additional information and supporting documents (contract, invoice, IDN, certificates) with codes.",
  "45": "Customs value of the item in UZS.",
  "46": "Statistical value in USD.",
  "47": "Calculation of payments: type, base, rate, amount, payment method.",
  B: "Accounting details: summary of all payments.",
  "54": "Place and date, signature of the declarant (E-IMZO in ed1.customs.uz).",
};

export const BOX_GUIDE_EXTRA: Record<string, string> = {
  "47-SP": "Box 47 column СП: payment method — БН non-cash, ОО exempt, УН conditional, ОП deferred, РП installments.",
};

export const REQUIRED_DOCS_IM40 = [
  { id: "contract", label: "Foreign trade contract registered in E-Contract (IDN)" },
  { id: "invoice", label: "Commercial invoice" },
  { id: "packing_list", label: "Packing list / specification" },
  { id: "transport", label: "Transport document (CMR, waybill, B/L or AWB)" },
  { id: "origin", label: "Certificate of origin (needed for preferential rates)" },
] as const;
