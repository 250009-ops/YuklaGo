// Shared data model between the Electron main process (agents, tools, storage)
// and the React renderer.

export type Regime = "IM40" | "EX10" | "KTD";
export type BaseRegime = "IM40" | "EX10";
export type PaymentMethod = "БН" | "КТ" | "УН" | "ОО" | "ОП" | "РП";
export type OriginTreatment = "mfn" | "preferential" | "non_mfn";

export type DocType =
  | "invoice"
  | "contract"
  | "specification"
  | "packing_list"
  | "cmr"
  | "bill_of_lading"
  | "awb"
  | "certificate_of_origin"
  | "certificate_of_conformity"
  | "other";

export interface Party {
  name: string | null;
  address: string | null;
  country: string | null; // ISO 3166-1 alpha-2
  tax_id: string | null; // STIR / INN for Uzbek parties
}

export interface ExtractedItem {
  line_no: number;
  description: string;
  hs_code_from_docs: string | null;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  total_price: number;
  net_weight_kg: number | null;
  gross_weight_kg: number | null;
  packages: number | null;
  package_type: string | null;
  origin_country: string | null;
  manufacturer: string | null;
  trademark: string | null;
}

export interface ShipmentData {
  documents: {
    file_name: string;
    doc_type: DocType;
    number: string | null;
    date: string | null; // YYYY-MM-DD
    summary: string;
  }[];
  seller: Party;
  buyer: Party;
  contract: {
    number: string | null;
    date: string | null;
    total_amount: number | null;
    currency: string | null;
    idn: string | null;
    valid_until: string | null;
  };
  invoice: {
    number: string | null;
    date: string | null;
    currency: string | null; // ISO 4217 alpha
    total_amount: number | null;
    incoterms: string | null;
    incoterms_place: string | null;
  };
  transport: {
    mode: "road" | "rail" | "air" | "sea" | "multimodal" | "unknown";
    vehicle_ids: string | null;
    dispatch_country: string | null;
    freight_cost: number | null;
    freight_currency: string | null;
    freight_included_in_invoice: boolean | null;
    freight_after_border: number | null; // part of freight for carriage inside Uzbekistan (import) / outside (export)
    insurance_cost: number | null;
  };
  items: ExtractedItem[];
  totals: {
    packages: number | null;
    net_weight_kg: number | null;
    gross_weight_kg: number | null;
  };
  discrepancies: { severity: "error" | "warning" | "info"; message: string }[];
}

export interface HsClassification {
  line_no: number;
  hs_code: string; // 10 digits, TN VED / HS of Uzbekistan
  tnved_description: string;
  confidence: number; // 0..1
  reasoning: string;
  alternatives: { code: string; why: string }[];
  duty_rate_pct: number | null; // ad valorem estimate
  duty_specific: { amount: number; currency: string; per: string } | null; // e.g. 0.5 USD per kg
  excise_rate_pct: number | null;
  excise_note: string | null;
  non_tariff: string[]; // certificates/permits that may be required
  rate_source: string | null; // where the rate came from (URL or "model estimate")
}

export interface PaymentLine {
  code: string; // Box 47 payment type code
  name: string;
  base_uzs: number;
  rate_label: string;
  amount_uzs: number;
  verified: boolean;
  method: PaymentMethod; // Box 47 column "СП"
  source?: string | null; // where the rate came from
}

export interface ItemPayments {
  line_no: number;
  invoice_value: number; // in invoice currency
  freight_alloc: number; // in invoice currency
  insurance_alloc: number;
  customs_value_uzs: number;
  statistical_value_usd: number | null;
  lines: PaymentLine[];
  total_uzs: number;
}

export interface PaymentsResult {
  currency: string;
  exchange_rate: number; // UZS per 1 unit of invoice currency
  usd_rate: number | null;
  rate_date: string | null;
  rate_source: string;
  items: ItemPayments[];
  fee: PaymentLine; // customs clearance fee, per declaration
  extra_fees: PaymentLine[]; // e.g. code 12 after-hours fee
  total_cv_usd: number | null;
  origin_treatment: OriginTreatment;
  totals: Record<string, number>; // by payment code
  grand_total_uzs: number;
  notes: string[];
}

export type IssueSeverity = "error" | "warning" | "info";

export interface Issue {
  id: string;
  severity: IssueSeverity;
  box: string | null;
  message: string;
  fix: string | null;
  source: "validator" | "agent" | "documents";
}

export interface ChecklistItem {
  id: string;
  label: string;
  status: "done" | "todo" | "missing" | "check";
  detail: string | null;
}

export interface DeclarationItem {
  box32_item_no: number;
  box31_description: string;
  box31_packages: string;
  box33_hs_code: string;
  box34_origin: string;
  box35_gross_kg: number | null;
  box37_procedure: string;
  box38_net_kg: number | null;
  box41_supp_units: string | null;
  box42_price: number;
  box43_valuation_method: string;
  box44_documents: string[];
  box45_customs_value_uzs: number;
  box46_statistical_value_usd: number | null;
  box47: PaymentLine[];
}

export interface Declaration {
  regime: BaseRegime;
  boxes: Record<string, string>; // header boxes "1", "2", "8", ... -> value
  items: DeclarationItem[];
  boxB: string; // payment summary
  generated_at: string;
  flags: string[]; // unverified assumptions used in this draft
}

export interface AttachedFile {
  id: string;
  name: string;
  path: string; // stored copy inside the case folder
  mime: string;
  size: number;
  kind: "pdf" | "image" | "spreadsheet" | "docx" | "text" | "unsupported";
}

export type StepStatus = "pending" | "running" | "done" | "error" | "skipped";

export interface AgentStep {
  id: string;
  agent: AgentId;
  title: string;
  status: StepStatus;
  started_at: string | null;
  finished_at: string | null;
  thinking: string; // summarized reasoning shown to the user
  log: StepLogEntry[];
  output_summary: string | null;
  error: string | null;
}

export interface StepLogEntry {
  at: string;
  kind: "info" | "tool" | "search" | "result" | "warn";
  text: string;
}

export type AgentId =
  | "intake"
  | "classifier"
  | "compliance"
  | "valuation"
  | "drafter"
  | "validator"
  | "exporter"
  | "reviewer"
  | "assistant";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "run";
  text: string;
  at: string;
  attachments?: string[]; // file ids
  run_id?: string; // for role "run"
}

export interface Run {
  id: string;
  started_at: string;
  finished_at: string | null;
  status: "running" | "done" | "error" | "cancelled";
  steps: AgentStep[];
}

export interface Case {
  id: string;
  title: string;
  client_id: string | null;
  regime: Regime;
  created_at: string;
  updated_at: string;
  status: "new" | "processing" | "needs_review" | "ready" | "error";
  files: AttachedFile[];
  messages: ChatMessage[];
  runs: Run[];
  shipment: ShipmentData | null;
  classification: HsClassification[];
  payments: PaymentsResult | null;
  declaration: Declaration | null;
  issues: Issue[];
  checklist: ChecklistItem[];
  xml: string | null;
  xml_check: GtdXmlCheck | null; // GTDXML required-field / length check
  base_regime: BaseRegime; // for KTD: regime of the original declaration
  parent_id: string | null; // for KTD: the case being corrected
  original: { declaration: Declaration; payments: PaymentsResult } | null; // KTD snapshot
  diff: DiffEntry[];
  exports: { kind: "xml" | "json" | "pdf"; path: string; at: string }[];
  drafter: DrafterOutput | null;
  compliance: Issue[];
  overrides: CaseOverrides;
  demo: boolean;
  filed_at?: string | null; // broker marked it signed and filed on ED1; unlocks KTD corrections
}

export interface DrafterOutput {
  items: {
    line_no: number;
    box31_description: string;
    box41_supp_units: string | null;
    box44_documents: string[];
  }[];
  box24_transaction_nature: string | null;
  box30_goods_location: string | null;
  notes: string[];
}

export interface DiffEntry {
  box: string;
  item: number | null;
  label: string;
  before: string;
  after: string;
}

export interface GtdXmlCheck {
  missing: { path: string; el: string; desc: string }[]; // required by the spec but empty
  too_long: { path: string; el: string; desc: string; max: number; len: number }[];
  assumptions: string[];
  filled: number;
}

export interface TariffPreview {
  name: string;
  total: number;
  sample: TariffEntry[];
  errors: string[];
}
export interface TariffEntry {
  code: string; // 4-10 digit prefix
  duty_pct: number | null;
  specific: { amount: number; currency: string; per: string } | null;
  excise_pct: number | null;
  export_duty_pct: number | null;
  note: string;
}

export interface CaseOverrides {
  declaration_date?: string | null; // CBU rate date; defaults to today
  origin_treatment?: OriginTreatment | null;
  after_hours?: boolean;
  transit_processing?: boolean; // fee code 11 instead of the regular fee
  contract_idn?: string | null;
  box_values?: Record<string, string>; // declarant edits to header boxes
  confirmed?: Record<string, boolean>; // provenance: fields the declarant confirmed ("b8", "i1.33")
  preliminary?: boolean; // preliminary declaration: 20% fee discount
  payment_methods?: Record<string, PaymentMethod>; // payment code -> method
  original_gtd_number?: string | null; // KTD: registration number of the corrected GTD
  ktd_reason?: string | null;
  ktd_change_code?: string | null; // GTDXML P230T1
  ktd_payment_effect_code?: string | null; // GTDXML P231T1
  arrival_date?: string | null; // GTDXML P104T1, YYYY-MM-DD
  declarant_seq_no?: string | null; // GTDXML P210T1
  principal_info?: string | null; // P78T1, Box 50 principal
  storage_responsible?: string | null; // P79T1
  poa_info?: string | null; // P208T1, power of attorney: number, date, validity
  vehicle_country?: string | null; // P5T5, ISO alpha-2 of the vehicle's registration
  exchange_rate?: number | null;
  usd_rate?: number | null;
  rate_date?: string | null;
  freight_uzs_to_border?: number | null; // if known separately
  customs_post_code?: string | null;
  transaction_nature_code?: string | null;
  duty_rates?: Record<number, number>; // line_no -> %
  excise_rates?: Record<number, number>;
  hs_codes?: Record<number, string>;
}

export interface Client {
  id: string;
  name: string;
  stir: string; // tax id (STIR / INN)
  address: string;
  contact: string;
  notes: string;
}

export interface BrokerProfile {
  company_name: string;
  stir: string;
  license_no: string;
  declarant_name: string;
  declarant_certificate_no: string;
  phone: string;
  address?: string; // GTDXML P40T1
  city?: string; // place of filling, P84T1
  declarant_pinfl?: string; // P86T1
  email?: string; // P211T1
}

export interface Settings {
  model: string;
  effort: "low" | "medium" | "high" | "xhigh" | "max";
  web_research: boolean;
  language: "en" | "uz" | "ru";
  vat_rate_pct: number;
  brv_uzs: number;
  fee_mode: "tiered" | "percent" | "fixed_brv";
  fee_tiers: { up_to_usd: number | null; brv: number }[];
  fee_ktd_brv: number;
  fee_transit_processing_brv: number;
  fee_after_hours_brv: number;
  fee_preliminary_discount_pct: number;
  non_mfn_multiplier: number;
  settings_version: number;
  fee_percent: number;
  fee_min_brv: number;
  fee_max_brv: number;
  fee_fixed_brv: number;
  default_customs_post: string;
  broker: BrokerProfile;
  /** "api": Anthropic API key (default, real use). "plan": local test mode on the owner's Claude plan via the Claude Code CLI. */
  ai_mode: "api" | "plan";
  /** Faster model for the simpler steps (reading documents, compliance, drafting, final review). Empty = use `model` everywhere. */
  fast_model: string;
  has_api_key: boolean; // derived, never the key itself
  has_plan_token: boolean; // derived, never the token itself
}

// Events streamed from main -> renderer while agents work.
export type AgentEvent =
  | { type: "run-started"; caseId: string; run: Run }
  | { type: "step-update"; caseId: string; runId: string; step: AgentStep }
  | { type: "thinking-delta"; caseId: string; runId: string; stepId: string; text: string }
  | { type: "assistant-delta"; caseId: string; messageId: string; text: string }
  | { type: "case-updated"; caseId: string; case: Case }
  | { type: "run-finished"; caseId: string; runId: string; status: Run["status"] }
  | { type: "chat-state"; caseId: string; active: boolean };

// ---- ED1 portal agent (v0.4.0) ------------------------------------------------
export type PortalMode = "file" | "status" | "instruct";
export interface PortalLogEntry {
  kind: "info" | "tool" | "result" | "warn" | "guard";
  text: string;
  at: string;
  /** Raw tool call or internal detail: shown only in the Technical log. */
  tech?: boolean;
}
export interface PortalResult {
  outcome: "ready_to_sign" | "needs_declarant" | "validated_clean" | "blocked" | "info";
  headline: string;
  summary: string;
  details?: string;
  /** The agent stopped because the declarant has to log in first. */
  needs_login?: boolean;
  /** The task that produced this result, so Continue can repeat it. */
  mode?: PortalMode;
  edits_made: string[];
  remaining_errors: string[];
  next_step_for_declarant: string;
  at: string;
}
export interface PortalState {
  open: boolean;
  caseId: string | null;
  url: string;
  title: string;
  phase: "idle" | "working";
  mode: PortalMode | null;
  log: PortalLogEntry[];
  result: PortalResult | null;
  downloads: { name: string; path: string; at: string; analysis: string | null }[];
  loading?: boolean;
  canGoBack?: boolean;
}
export type PortalEvent = { type: "state"; state: PortalState } | { type: "log"; entry: PortalLogEntry };

export interface YuklagoApi {
  listCases(): Promise<Case[]>;
  getCase(id: string): Promise<Case | null>;
  createCase(input: { title?: string; client_id?: string | null; regime?: BaseRegime }): Promise<Case>;
  createCorrection(caseId: string): Promise<Case>;
  importTariff(): Promise<{ count: number; message: string }>;
  tariffInfo(): Promise<{ count: number; updated: string | null }>;
  exportTariffTemplate(): Promise<string | null>;
  previewTariff(source: { text: string; name: string } | null): Promise<TariffPreview | null>;
  commitTariff(): Promise<{ count: number; message: string }>;
  searchTariff(q: string): Promise<{ total: number; rows: TariffEntry[] }>;
  readFile(caseId: string, fileId: string): Promise<{ kind: AttachedFile["kind"]; mime: string; data?: Uint8Array; text?: string } | null>;
  updateCase(id: string, patch: Partial<Pick<Case, "title" | "client_id" | "regime" | "overrides" | "filed_at">>): Promise<Case>;
  deleteCase(id: string): Promise<void>;
  pickFiles(): Promise<string[]>;
  attachFiles(caseId: string, paths: string[]): Promise<Case>;
  attachFileData(caseId: string, files: { name: string; data: ArrayBuffer }[]): Promise<Case>;
  removeFile(caseId: string, fileId: string): Promise<Case>;
  openFile(caseId: string, fileId: string): Promise<void>;
  loadSamples(caseId: string): Promise<Case>;
  sendMessage(caseId: string, text: string): Promise<void>;
  runPipeline(caseId: string): Promise<void>;
  recalculate(caseId: string): Promise<Case>;
  cancel(caseId: string): Promise<void>;
  exportFile(caseId: string, kind: "xml" | "json" | "pdf"): Promise<string | null>;
  getSettings(): Promise<Settings>;
  saveSettings(s: Partial<Settings>): Promise<Settings>;
  setApiKey(key: string | null): Promise<Settings>;
  testApiKey(): Promise<{ ok: boolean; message: string }>;
  setPlanToken(token: string | null): Promise<Settings>;
  portalOpen(caseId: string): Promise<PortalState>;
  portalState(): Promise<PortalState>;
  portalRun(caseId: string, mode: PortalMode, instruction?: string | null): Promise<void>;
  portalStop(): Promise<void>;
  portalHome(): Promise<void>;
  portalReload(): Promise<void>;
  portalBack(): Promise<void>;
  /** Where the ED1 canvas is in the window (CSS px), or null to hide the live view. */
  portalBounds(r: { x: number; y: number; width: number; height: number } | null): void;
  portalShowFile(path: string): Promise<void>;
  onPortalEvent(cb: (e: PortalEvent) => void): () => void;
  listClients(): Promise<Client[]>;
  saveClient(c: Partial<Client> & { name: string }): Promise<Client>;
  deleteClient(id: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  onEvent(cb: (e: AgentEvent) => void): () => void;
  platform: string;
}
