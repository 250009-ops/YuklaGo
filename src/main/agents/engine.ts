// The agent team. Runs the pipeline for a case, streams every step to the UI,
// and hosts the follow-up chat assistant.
//
//   intake ─▶ classifier ┐
//          └▶ compliance ┴▶ valuation ─▶ drafter ─▶ validator ─▶ exporter ─▶ reviewer

import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type {
  AgentEvent,
  AgentId,
  AgentStep,
  Case,
  ChatMessage,
  Client,
  Issue,
  Run,
  Settings,
} from "../../shared/types";
import { DEMO_CLASSIFICATION, DEMO_COMPLIANCE, DEMO_DRAFTER, DEMO_RATE, DEMO_SHIPMENT, DEMO_THINKING, demoReview } from "../demo";
import { fileToBlocks } from "../files";
import { BOX_GUIDE } from "../knowledge/reference";
import type { Store } from "../store";
import { buildDeclaration } from "../tools/declaration";
import { calculatePayments } from "../tools/payments";
import { fetchCbuRates } from "../tools/rates";
import { buildChecklist, validateDeclaration } from "../tools/validate";
import { buildGtdXml, type GtdXmlInput } from "../tools/gtdxml";
import { diffDeclarations, paymentDifference } from "../tools/ktd";
import { AgentError, describeApiError, runAgent, type ClientTool, type ContentBlock } from "./claude";
import { PlanClient } from "./plan";
import {
  ASSISTANT_PROMPT,
  CLASSIFIER_PROMPT,
  COMPLIANCE_PROMPT,
  DRAFTER_PROMPT,
  INTAKE_PROMPT,
  REVIEWER_PROMPT,
} from "./prompts";
import { ClassificationSchema, ComplianceSchema, DrafterSchema, ShipmentSchema } from "./schemas";

const STEP_TITLES: Record<AgentId, string> = {
  intake: "Reading documents",
  classifier: "Classifying goods (TN VED)",
  compliance: "Checking contract & E-Contract",
  valuation: "Calculating customs value & payments",
  drafter: "Drafting the declaration",
  validator: "Validating against Instruction #2773",
  exporter: "Generating XML draft",
  reviewer: "Final review",
  assistant: "Assistant",
};

const now = () => new Date().toISOString();
const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Engine {
  private running = new Map<string, AbortController>();

  constructor(
    private store: Store,
    private emit: (e: AgentEvent) => void,
  ) {}

  private client(): Anthropic | PlanClient | null {
    // Local test mode: the owner's Claude plan through the Claude Code CLI (token optional if the CLI is signed in).
    if (this.store.getSettings().ai_mode === "plan") return new PlanClient(this.store.getPlanToken());
    const key = this.store.getApiKey();
    return key ? new Anthropic({ apiKey: key, maxRetries: 3 }) : null;
  }

  isRunning(caseId: string) {
    return this.running.has(caseId);
  }

  cancel(caseId: string) {
    this.running.get(caseId)?.abort();
  }

  private save(c: Case) {
    this.store.saveCase(c);
    this.emit({ type: "case-updated", caseId: c.id, case: c });
  }

  private clientOf(c: Case): Client | null {
    return c.client_id ? this.store.listClients().find((x) => x.id === c.client_id) ?? null : null;
  }

  // ------------------------------------------------------------------------
  // Deterministic part: payments -> declaration -> validation -> checklist -> XML
  // ------------------------------------------------------------------------
  async recompute(c: Case, settings = this.store.getSettings()): Promise<Case> {
    if (!c.shipment) return c;
    if (c.overrides.contract_idn) c.shipment.contract.idn = c.overrides.contract_idn;
    let rates: Record<string, number> = { UZS: 1 };
    let rateDate: string | null = null;
    let rateSource = "";
    if (c.overrides.exchange_rate == null || c.overrides.usd_rate == null) {
      // CBU rate on the declaration date (today unless the declarant sets one).
      const cbu = await fetchCbuRates(c.overrides.declaration_date ?? c.overrides.rate_date ?? null);
      if (cbu.ok) {
        rates = cbu.rates;
        rateDate = cbu.date;
        rateSource = cbu.source;
      } else if (c.demo) {
        rates = { UZS: 1, USD: DEMO_RATE.USD };
        rateSource = DEMO_RATE.source;
      } else {
        rateSource = `CBU rates unavailable (${cbu.error})`;
      }
    }
    c.payments = calculatePayments({
      shipment: c.shipment,
      classification: c.classification,
      overrides: c.overrides,
      settings,
      rates,
      rateDate,
      rateSource,
      regime: c.base_regime,
      isCorrection: c.regime === "KTD",
      tariff: this.store.getTariff().entries,
    });
    const reference = `YLG-${c.id.slice(0, 8).toUpperCase()}`;
    c.declaration = buildDeclaration({
      shipment: c.shipment,
      classification: c.classification,
      payments: c.payments,
      drafter: c.drafter,
      overrides: c.overrides,
      broker: settings.broker,
      client: this.clientOf(c),
      defaultPost: settings.default_customs_post,
      reference,
      regime: c.base_regime,
    });
    for (const [n, v] of Object.entries(c.overrides.box_values ?? {})) if (v != null) c.declaration.boxes[n] = v;
    const validatorIssues = validateDeclaration(c.declaration, c.shipment, c.classification, c.payments);
    c.issues = [...validatorIssues, ...c.compliance];
    c.checklist = buildChecklist(c.shipment, c.classification, c.base_regime);
    let ktd: GtdXmlInput["ktd"];
    if (c.regime === "KTD" && c.original) {
      c.diff = diffDeclarations(c.original.declaration, c.declaration);
      const paymentDiff = paymentDifference(c.original.payments, c.payments);
      ktd = { original: c.overrides.original_gtd_number ?? "", reason: c.overrides.ktd_reason ?? "", diff: c.diff, paymentDiff };
      if (!c.overrides.original_gtd_number) {
        c.issues.unshift({ id: "ktd1", severity: "error", box: "C", message: "Registration number of the original GTD is missing.", fix: "Enter it on the Changes tab.", source: "validator" });
      }
      if (c.diff.length === 0) {
        c.issues.unshift({ id: "ktd2", severity: "warning", box: null, message: "No changes against the original declaration yet.", fix: "Edit the goods, weights, values or codes, or ask the assistant.", source: "validator" });
      }
    }
    const gx = buildGtdXml({
      declaration: c.declaration,
      payments: c.payments,
      shipment: c.shipment,
      overrides: c.overrides,
      broker: settings.broker,
      client: this.clientOf(c),
      regime: c.base_regime,
      post: c.overrides.customs_post_code || settings.default_customs_post || "",
      ktd,
    });
    c.xml = gx.xml;
    c.xml_check = gx.check;
    if (gx.check.missing.length || gx.check.too_long.length) {
      c.issues.push({
        id: "gtdxml",
        severity: "warning",
        box: null,
        message: `Customs XML: ${gx.check.missing.length} required field(s) empty${gx.check.too_long.length ? `, ${gx.check.too_long.length} too long` : ""}.`,
        fix: "See the XML section for the list.",
        source: "validator",
      });
    }
    c.status = c.issues.some((i) => i.severity === "error") ? "needs_review" : "ready";
    return c;
  }

  // ------------------------------------------------------------------------
  // KTD / BDT: start a correction of a finished declaration
  // ------------------------------------------------------------------------
  async createCorrection(parentId: string): Promise<Case> {
    const p = this.store.getCase(parentId);
    if (!p?.declaration || !p.payments || !p.shipment) throw new Error("Finish the declaration first; a correction needs the original draft.");
    const settings = this.store.getSettings();
    const base = p.regime === "KTD" ? p.base_regime : (p.regime as "IM40" | "EX10");
    const k = this.store.newCase({
      title: `KTD · ${p.title}`,
      client_id: p.client_id,
      regime: "KTD",
      base_regime: base,
      parent_id: p.id,
      original: { declaration: structuredClone(p.declaration), payments: structuredClone(p.payments) },
    });
    // Copy the source documents so the correction can be checked side by side and stays independent of the original case.
    k.files = p.files.flatMap((f) => {
      try {
        const dest = path.join(this.store.filesDir(k.id), path.basename(f.path));
        fs.copyFileSync(f.path, dest);
        return [{ ...f, id: randomUUID(), path: dest }];
      } catch {
        return [];
      }
    });
    k.shipment = structuredClone(p.shipment);
    k.classification = structuredClone(p.classification);
    k.drafter = structuredClone(p.drafter);
    k.compliance = [];
    // Same rate as the original declaration unless the declarant changes it.
    k.overrides = {
      ...structuredClone(p.overrides),
      exchange_rate: p.payments.exchange_rate,
      usd_rate: p.payments.usd_rate,
      original_gtd_number: null,
      ktd_reason: null,
    };
    k.messages.push({
      id: randomUUID(),
      role: "assistant",
      text: `Correction (KTD/BDT) started from **${p.title}**. Enter the registration number of the original GTD on the **Changes** tab, then change what needs correcting on the Goods or Payments tabs or tell me here (for example "net weight of item 2 is 1,700 kg"). I'll list every changed box and the payment difference; the fee is ${settings.fee_ktd_brv * 100}% BRV (code 43).`,
      at: now(),
    });
    await this.recompute(k, settings);
    this.save(k);
    return k;
  }

  // ------------------------------------------------------------------------
  // Pipeline
  // ------------------------------------------------------------------------
  async runPipeline(caseId: string) {
    if (this.running.has(caseId)) return;
    const c = this.store.getCase(caseId);
    if (!c) throw new Error("Case not found");
    if (c.regime === "KTD") throw new Error("A correction (KTD) is edited directly: change values on the panels or ask the assistant.");
    if (c.files.length === 0) throw new Error("Attach the invoice, contract and packing list first.");
    const isExport = c.base_regime === "EX10";
    const regimeName = isExport ? "EX-10 export from Uzbekistan" : "IM-40 import into Uzbekistan";
    const client = this.client();
    if (!client && !c.demo) {
      throw new Error("Add your Anthropic API key in Settings, or load the sample documents to try demo mode.");
    }
    const settings = this.store.getSettings();
    const abort = new AbortController();
    this.running.set(caseId, abort);

    const order: AgentId[] = ["intake", "classifier", "compliance", "valuation", "drafter", "validator", "exporter", "reviewer"];
    const run: Run = {
      id: randomUUID(),
      started_at: now(),
      finished_at: null,
      status: "running",
      steps: order.map((agent) => ({
        id: `${agent}`,
        agent,
        title: STEP_TITLES[agent],
        status: "pending",
        started_at: null,
        finished_at: null,
        thinking: "",
        log: [],
        output_summary: null,
        error: null,
      })),
    };
    c.runs.push(run);
    c.messages.push({ id: randomUUID(), role: "run", text: "", at: now(), run_id: run.id });
    c.status = "processing";
    this.save(c);
    this.emit({ type: "run-started", caseId, run });

    const step = (agent: AgentId) => run.steps.find((s) => s.agent === agent)!;
    const push = (s: AgentStep) => {
      this.emit({ type: "step-update", caseId, runId: run.id, step: s });
      this.store.saveCase(c);
    };
    const start = (s: AgentStep) => {
      s.status = "running";
      s.started_at = now();
      push(s);
    };
    const finish = (s: AgentStep, summary: string) => {
      s.status = "done";
      s.finished_at = now();
      s.output_summary = summary;
      push(s);
    };
    const log = (s: AgentStep) => (e: { kind: AgentStep["log"][number]["kind"]; text: string }) => {
      s.log.push({ ...e, at: now() });
      push(s);
    };
    const thinking = (s: AgentStep) => (text: string) => {
      s.thinking += text;
      this.emit({ type: "thinking-delta", caseId, runId: run.id, stepId: s.id, text });
    };
    const demoThink = async (s: AgentStep) => {
      for (const word of (DEMO_THINKING[s.agent] ?? "").split(/(?<= )/)) {
        thinking(s)(word);
        await sleep(25);
      }
    };
    // Simpler steps run on the faster model; HS classification keeps the main model.
    const fast = settings.fast_model || settings.model;
    const common = (s: AgentStep) => ({
      client: client!,
      settings,
      signal: abort.signal,
      onThinking: thinking(s),
      onLog: log(s),
    });

    try {
      // 1. Intake -----------------------------------------------------------
      const sIntake = step("intake");
      start(sIntake);
      const docBlocks: ContentBlock[] = [];
      for (const f of c.files) {
        log(sIntake)({ kind: "info", text: `Reading ${f.name}` });
        docBlocks.push(...(await fileToBlocks(f)));
      }
      const cl = this.clientOf(c);
      if (c.demo) {
        await demoThink(sIntake);
        c.shipment = structuredClone(DEMO_SHIPMENT);
      } else {
        const r = await runAgent({
          ...common(sIntake),
          model: fast,
          system: INTAKE_PROMPT,
          messages: [
            {
              role: "user",
              content: [
                ...docBlocks,
                {
                  type: "text",
                  text: `Regime: ${regimeName}. Extract the shipment record from these ${c.files.length} document(s).${cl ? ` Our client (the ${isExport ? "Uzbek exporter, i.e. the seller" : "Uzbek importer, i.e. the buyer"}) is ${cl.name}, STIR ${cl.stir}.` : ""}`,
                },
              ],
            },
          ],
          submit: { description: "Submit the consolidated shipment record.", schema: ShipmentSchema },
        });
        c.shipment = r.result!;
      }
      const sh = c.shipment!;
      finish(
        sIntake,
        `${sh.documents.length} documents · ${sh.items.length} goods lines · ${sh.invoice.currency ?? ""} ${fmt(sh.invoice.total_amount ?? 0)} · ${sh.invoice.incoterms ?? "no Incoterms"}`,
      );
      if (c.title.startsWith("Declaration #") && sh.invoice.number) c.title = `${sh.seller.name?.split(/[ ,]/)[0] ?? "Import"} · ${sh.invoice.number}`;
      this.save(c);

      // 2+3. Classifier and compliance in parallel ---------------------------
      const sCls = step("classifier");
      const sComp = step("compliance");
      start(sCls);
      start(sComp);
      const shipmentJson = JSON.stringify(sh, null, 1);
      const clsTask = (async () => {
        if (c.demo) {
          await demoThink(sCls);
          return structuredClone(DEMO_CLASSIFICATION);
        }
        const r = await runAgent({
          ...common(sCls),
          system: CLASSIFIER_PROMPT,
          webSearch: settings.web_research,
          messages: [
            {
              role: "user",
              content: `${isExport ? "Classify these goods lines for EXPORT from Uzbekistan (EX-10). Give the export duty rate in duty_rate_pct (usually 0, null if unknown), no import duty, no excise; list export permits/licences in non_tariff." : "Classify these goods lines for import into Uzbekistan (IM-40)."}\n\n${JSON.stringify(
                sh.items.map((i) => ({ line_no: i.line_no, description: i.description, hs_code_from_docs: i.hs_code_from_docs, origin: i.origin_country, trademark: i.trademark })),
                null,
                1,
              )}`,
            },
          ],
          submit: { description: "Submit the classification for every line.", schema: ClassificationSchema },
        });
        return r.result!.items;
      })();
      const compTask = (async () => {
        if (c.demo) {
          await demoThink(sComp);
          return structuredClone(DEMO_COMPLIANCE);
        }
        const r = await runAgent({
          ...common(sComp),
          model: fast,
          system: COMPLIANCE_PROMPT,
          messages: [
            {
              role: "user",
              content: [...docBlocks, { type: "text", text: `Extracted record for reference:\n${shipmentJson}\n\nCheck contract and E-Contract compliance for this ${regimeName}.${isExport ? " For export also check: export contract registered in E-Contract, foreign currency proceeds terms, certificate of origin for the destination." : ""}` }],
            },
          ],
          submit: { description: "Submit the compliance findings.", schema: ComplianceSchema },
        });
        return r.result!;
      })();

      // The drafter only needs the shipment and HS codes, so it starts as soon as the
      // classifier is done, while compliance and valuation are still running.
      const sDraft = step("drafter");
      const draftTask = clsTask.then(async (cls) => {
        c.classification = cls;
        finish(sCls, cls.map((x) => `${x.line_no}: ${x.hs_code} (${Math.round(x.confidence * 100)}%)`).join(" · "));
        this.save(c);
        start(sDraft);
        if (c.demo) {
          await demoThink(sDraft);
          return structuredClone(DEMO_DRAFTER);
        }
        const r = await runAgent({
          ...common(sDraft),
          model: fast,
          system: DRAFTER_PROMPT,
          messages: [
            {
              role: "user",
              content: `Shipment:\n${shipmentJson}\n\nHS codes:\n${JSON.stringify(cls.map((x) => ({ line_no: x.line_no, hs_code: x.hs_code, desc: x.tnved_description })), null, 1)}\n\nWrite the ${isExport ? "EX-10" : "IM-40"} item texts.`,
            },
          ],
          submit: { description: "Submit the drafted box texts.", schema: DrafterSchema },
        });
        return r.result!;
      });
      draftTask.catch(() => undefined); // awaited below; avoids an unhandled rejection if compliance fails first

      const [, comp] = await Promise.all([
        clsTask.catch((e) => {
          throw Object.assign(e, { step: sCls });
        }),
        compTask.catch((e) => {
          throw Object.assign(e, { step: sComp });
        }),
      ]);
      c.compliance = comp.findings.map<Issue>((f, i) => ({
        id: `c${i + 1}`,
        severity: f.severity,
        box: f.box,
        message: f.message,
        fix: f.fix,
        source: "agent",
      }));
      finish(sComp, comp.summary);
      this.save(c);

      // 4. Valuation (deterministic) -----------------------------------------
      const sVal = step("valuation");
      start(sVal);
      log(sVal)({ kind: "tool", text: "fetch_cbu_rates()" });
      await this.recompute(c, settings);
      const p = c.payments!;
      log(sVal)({ kind: "result", text: `Rate: ${p.exchange_rate} UZS/${p.currency} · ${p.rate_source}` });
      for (const n of p.notes) log(sVal)({ kind: "info", text: n });
      log(sVal)({ kind: "tool", text: "calculate_box47_payments()" });
      finish(sVal, `Customs value ${fmt(p.items.reduce((a, i) => a + i.customs_value_uzs, 0))} UZS · payments ${fmt(p.grand_total_uzs)} UZS`);
      this.save(c);

      // 5. Drafter (started above) ---------------------------------------------
      c.drafter = await draftTask.catch((e) => {
        throw Object.assign(e, { step: sDraft.status === "running" ? sDraft : sCls });
      });
      finish(sDraft, `${c.drafter!.items.length} items drafted · Boxes 31, 41, 44`);

      // 6+7. Validator and exporter ---------------------------------------------
      const sValid = step("validator");
      start(sValid);
      await this.recompute(c, settings);
      log(sValid)({ kind: "tool", text: "validate_gtd_schema()" });
      const errors = c.issues.filter((i) => i.severity === "error").length;
      const warnings = c.issues.filter((i) => i.severity === "warning").length;
      finish(sValid, `${errors} errors · ${warnings} warnings`);
      const sExp = step("exporter");
      start(sExp);
      log(sExp)({ kind: "tool", text: "generate_gtdxml()" });
      finish(sExp, `${(c.xml?.length ?? 0).toLocaleString()} characters · customs GTDXML format${c.xml_check?.missing.length ? `, ${c.xml_check.missing.length} required fields empty` : ""}`);
      this.save(c);

      // 8. Reviewer (streams into the chat) -------------------------------------
      const sRev = step("reviewer");
      start(sRev);
      const msg: ChatMessage = { id: randomUUID(), role: "assistant", text: "", at: now() };
      c.messages.push(msg);
      this.save(c);
      const payLines = Object.entries(p.totals).map(([code, amount]) => {
        const name =
          [p.fee, ...p.extra_fees].find((l) => l.code === code)?.name ?? p.items.flatMap((i) => i.lines).find((l) => l.code === code)?.name ?? code;
        return `${name} (${code}): ${fmt(amount)}`;
      });
      if (c.demo) {
        await demoThink(sRev);
        const text = demoReview(fmt(p.grand_total_uzs), payLines, errors);
        for (const chunk of text.match(/[\s\S]{1,12}/g) ?? []) {
          msg.text += chunk;
          this.emit({ type: "assistant-delta", caseId, messageId: msg.id, text: chunk });
          await sleep(8);
        }
      } else {
        const lastUser = [...c.messages].reverse().find((m) => m.role === "user")?.text ?? "";
        await runAgent({
          ...common(sRev),
          model: fast,
          system: REVIEWER_PROMPT,
          onText: (t) => {
            msg.text += t;
            this.emit({ type: "assistant-delta", caseId, messageId: msg.id, text: t });
          },
          messages: [
            {
              role: "user",
              content: `Regime: ${regimeName}.\nUser's last message: ${lastUser || "(none)"}\nIf that message does not settle the language, write the report in ${{ en: "English", uz: "Uzbek (Latin script)", ru: "Russian" }[this.store.getSettings().language] ?? "English"} (the app's interface language).\n\nPayments by type (UZS): ${payLines.join("; ")}; total ${fmt(p.grand_total_uzs)}\n\nIssues:\n${c.issues.map((i) => `[${i.severity}] ${i.box ? `Box ${i.box}: ` : ""}${i.message}`).join("\n")}\n\nUnverified assumptions:\n${c.declaration!.flags.join("\n")}`,
            },
          ],
        });
      }
      finish(sRev, "Report ready");
      run.status = "done";
    } catch (e) {
      const failed = (e as { step?: AgentStep }).step ?? run.steps.find((s) => s.status === "running");
      const cancelled = abort.signal.aborted;
      for (const s of run.steps) {
        if (s.status === "running" || s.status === "pending") {
          s.status = s === failed && !cancelled ? "error" : "skipped";
          if (s === failed) s.error = cancelled ? "Cancelled" : e instanceof AgentError ? e.message : describeApiError(e);
          s.finished_at = now();
          this.emit({ type: "step-update", caseId, runId: run.id, step: s });
        }
      }
      run.status = cancelled ? "cancelled" : "error";
      c.status = c.shipment ? "needs_review" : "error";
      c.messages.push({
        id: randomUUID(),
        role: "assistant",
        text: cancelled ? "Stopped." : `I couldn't finish: ${failed?.error ?? describeApiError(e)}`,
        at: now(),
      });
    } finally {
      run.finished_at = now();
      this.running.delete(caseId);
      this.save(c);
      this.emit({ type: "run-finished", caseId, runId: run.id, status: run.status });
    }
  }

  /** Tools that read and change a case. Shared by the chat assistant and the ED1 portal agent. */
  caseTools(caseId: string, settings: Settings, beforeSave?: (x: Case) => void): ClientTool[] {
    const live = () => {
      const x = this.store.getCase(caseId);
      if (!x) throw new Error("Case not found");
      return x;
    };
    const mutate = async (fn: (x: Case) => void) => {
      const x = live();
      fn(x);
      await this.recompute(x, settings);
      beforeSave?.(x);
      this.save(x);
      return summarise(x);
    };
    return [
      {
        name: "get_case",
        description: "Read the full current case: extracted shipment, HS codes, payments, issues and checklist.",
        schema: z.object({}),
        run: async () => JSON.stringify(caseView(live())).slice(0, 60000),
      },
      {
        name: "update_item",
        description: "Change fields of one goods line (as extracted from documents). Recalculates everything.",
        schema: z.object({
          line_no: z.number().int(),
          description: z.string().optional(),
          quantity: z.number().optional(),
          total_price: z.number().optional(),
          net_weight_kg: z.number().optional(),
          gross_weight_kg: z.number().optional(),
          origin_country: z.string().optional(),
          packages: z.number().optional(),
        }),
        run: async ({ line_no, ...fields }) =>
          mutate((x) => {
            const it = x.shipment?.items.find((i) => i.line_no === line_no);
            if (!it) throw new Error(`No line ${line_no}`);
            Object.assign(it, fields);
          }),
      },
      {
        name: "set_item_code_and_rates",
        description: "Set a confirmed HS code and/or duty and excise rates (%) for a goods line. Values set here count as confirmed by the declarant.",
        schema: z.object({
          line_no: z.number().int(),
          hs_code: z.string().regex(/^\d{10}$/).optional(),
          duty_rate_pct: z.number().min(0).max(100).optional(),
          excise_rate_pct: z.number().min(0).max(1000).optional(),
        }),
        run: async ({ line_no, hs_code, duty_rate_pct, excise_rate_pct }) =>
          mutate((x) => {
            if (hs_code) x.overrides.hs_codes = { ...x.overrides.hs_codes, [line_no]: hs_code };
            if (duty_rate_pct != null) x.overrides.duty_rates = { ...x.overrides.duty_rates, [line_no]: duty_rate_pct };
            if (excise_rate_pct != null) x.overrides.excise_rates = { ...x.overrides.excise_rates, [line_no]: excise_rate_pct };
          }),
      },
      {
        name: "set_case_values",
        description: "Set declaration-level values: CBU exchange rate (UZS per invoice currency unit), USD rate, declaration date (YYYY-MM-DD, used for the CBU rate), transport cost to border in UZS, customs post code (Box 29), transaction nature code (Box 24), contract IDN, origin treatment (mfn / preferential e.g. CIS ST-1 / non_mfn), after-hours clearance (code 12), processing/transit fee (code 11), preliminary declaration, Box 47 payment method per payment code (БН, КТ, УН, ОО, ОП), and for corrections the original GTD registration number and reason.",
        schema: z.object({
          declaration_date: z.string().optional(),
          origin_treatment: z.enum(["mfn", "preferential", "non_mfn"]).optional(),
          after_hours: z.boolean().optional(),
          preliminary: z.boolean().optional(),
          transit_processing: z.boolean().optional(),
          box_value: z.object({ box: z.string(), value: z.string() }).optional().describe("Overwrite a header box (e.g. 18 vehicle, 30 location) with the declarant's value"),
          payment_method: z.object({ code: z.string(), method: z.enum(["БН", "КТ", "УН", "ОО", "ОП", "РП"]) }).optional(),
          original_gtd_number: z.string().optional(),
          ktd_reason: z.string().optional(),
          exchange_rate: z.number().positive().optional(),
          usd_rate: z.number().positive().optional(),
          rate_date: z.string().optional(),
          freight_uzs_to_border: z.number().min(0).optional(),
          customs_post_code: z.string().optional(),
          transaction_nature_code: z.string().optional(),
          contract_idn: z.string().optional(),
        }),
        run: async ({ contract_idn, payment_method, box_value, ...rest }) =>
          mutate((x) => {
            Object.assign(x.overrides, rest);
            if (box_value) x.overrides.box_values = { ...x.overrides.box_values, [box_value.box]: box_value.value };
            if (payment_method) x.overrides.payment_methods = { ...x.overrides.payment_methods, [payment_method.code]: payment_method.method };
            if (contract_idn && x.shipment) x.shipment.contract.idn = contract_idn;
          }),
      },
      {
        name: "explain_box",
        description: "Get YukLaGo's working summary of what goes into a BYuD/GTD box (1-54, B).",
        schema: z.object({ box: z.string() }),
        run: async ({ box }) => BOX_GUIDE[box] ?? "No summary for this box; see Instruction #2773 (lex.uz/docs/2924953).",
      },
    ];
  }

  /** The Claude connection the agents use: API key, local plan mode, or null when neither is set up. */
  aiClient() {
    return this.client();
  }

  // ------------------------------------------------------------------------
  // Follow-up chat
  // ------------------------------------------------------------------------
  async chat(caseId: string, text: string) {
    const c = this.store.getCase(caseId);
    if (!c) throw new Error("Case not found");
    c.messages.push({ id: randomUUID(), role: "user", text, at: now() });
    const reply: ChatMessage = { id: randomUUID(), role: "assistant", text: "", at: now() };
    c.messages.push(reply);
    this.save(c);
    const stream = (t: string) => {
      reply.text += t;
      this.emit({ type: "assistant-delta", caseId, messageId: reply.id, text: t });
    };

    const client = this.client();
    if (!client) {
      this.emit({ type: "chat-state", caseId, active: false });
      stream(
        c.demo
          ? "This is demo mode, so I can't answer free-form questions. Add your Anthropic API key in **Settings** to talk to the agents. You can still edit rates and codes on the right-hand panels."
          : "Add your Anthropic API key in **Settings** first. Then attach the documents and press **Run agents**.",
      );
      this.save(c);
      return;
    }
    if (c.shipment == null && c.files.length > 0 && /^(run|start|go|process|boshla|запуск)/i.test(text.trim())) {
      this.save(c);
      return this.runPipeline(caseId);
    }

    const abort = new AbortController();
    this.running.set(caseId, abort);
    this.emit({ type: "chat-state", caseId, active: true });
    const settings = this.store.getSettings();
    const live = () => this.store.getCase(caseId) ?? c;
    // keep the streaming reply in sync when a tool rewrites the case
    const tools = this.caseTools(caseId, settings, (x) => {
      const m = x.messages.find((mm) => mm.id === reply.id);
      if (m) m.text = reply.text;
    });

    const history = c.messages
      .filter((m) => (m.role === "user" || m.role === "assistant") && m.id !== reply.id && m.text)
      .slice(-16)
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.text }));
    // The API requires the first message to be from the user.
    while (history.length && history[0].role !== "user") history.shift();
    try {
      await runAgent({
        client,
        settings: { ...settings, effort: settings.effort === "max" ? "high" : settings.effort },
        signal: abort.signal,
        system: ASSISTANT_PROMPT,
        // Plan mode cannot call get_case mid-turn, so it gets the full case up front instead.
        tools: client instanceof PlanClient ? tools.filter((t) => t.name !== "get_case" && t.name !== "explain_box") : tools,
        webSearch: settings.web_research,
        onText: stream,
        messages: [
          ...history.slice(0, -1),
          {
            role: "user",
            content: `[Case snapshot]\n${summarise(live())}${client instanceof PlanClient ? `\n\n[Full case]\n${JSON.stringify(caseView(live())).slice(0, 60000)}` : ""}\n\n[Message]\n${text}`,
          },
        ],
      });
    } catch (e) {
      stream(`\n\n_${abort.signal.aborted ? "Stopped." : describeApiError(e)}_`);
    } finally {
      this.running.delete(caseId);
      const x = live();
      const m = x.messages.find((mm) => mm.id === reply.id);
      if (m) m.text = reply.text || "(no reply)";
      this.save(x);
      this.emit({ type: "chat-state", caseId, active: false });
    }
  }
}

function caseView(c: Case) {
  return {
    title: c.title,
    shipment: c.shipment,
    classification: c.classification,
    overrides: c.overrides,
    payments: c.payments && {
      currency: c.payments.currency,
      exchange_rate: c.payments.exchange_rate,
      items: c.payments.items,
      fee: c.payments.fee,
      totals: c.payments.totals,
      grand_total_uzs: c.payments.grand_total_uzs,
      notes: c.payments.notes,
    },
    issues: c.issues,
    checklist: c.checklist,
  };
}

function summarise(c: Case): string {
  if (!c.shipment) return `Case "${c.title}": ${c.files.length} file(s) attached, not processed yet.`;
  const p = c.payments;
  return [
    `Case "${c.title}", regime ${c.regime}, status ${c.status}.`,
    `Invoice ${c.shipment.invoice.number ?? "?"} ${c.shipment.invoice.currency ?? ""} ${c.shipment.invoice.total_amount ?? "?"}, ${c.shipment.invoice.incoterms ?? ""}.`,
    `Items: ${c.shipment.items.map((i) => `#${i.line_no} ${i.description} → ${c.overrides.hs_codes?.[i.line_no] ?? c.classification.find((x) => x.line_no === i.line_no)?.hs_code ?? "?"}`).join("; ")}.`,
    p ? `Payments total ${fmt(p.grand_total_uzs)} UZS at ${p.exchange_rate} UZS/${p.currency}.` : "",
    `Issues: ${c.issues.filter((i) => i.severity === "error").length} errors, ${c.issues.filter((i) => i.severity === "warning").length} warnings.`,
  ].join("\n");
}

export type { Settings };
