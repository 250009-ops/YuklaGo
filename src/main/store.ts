// Local, file-based storage. Everything stays on the declarant's computer:
//   <userData>/cases/<id>/case.json, <userData>/cases/<id>/files/*
//   <userData>/clients.json, <userData>/settings.json, <userData>/key.bin (OS-encrypted)

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Case, Client, Settings, TariffEntry } from "../shared/types";
import { FEE_TIERS_PKM55 } from "./knowledge/reference";

export const DEFAULT_SETTINGS: Omit<Settings, "has_api_key" | "has_plan_token"> = {
  model: "claude-opus-5-5",
  ai_mode: "api",
  fast_model: "claude-sonnet-5-5",
  effort: "high",
  web_research: true,
  language: "en",
  vat_rate_pct: 12,
  brv_uzs: 440000, // from 1 Sept 2026, Decree UP-115 of 23.06.2026
  fee_mode: "tiered",
  fee_tiers: FEE_TIERS_PKM55,
  fee_ktd_brv: 0.25,
  fee_transit_processing_brv: 0.25,
  fee_after_hours_brv: 0.25,
  fee_preliminary_discount_pct: 20,
  non_mfn_multiplier: 2,
  settings_version: 2,
  fee_percent: 0.2,
  fee_min_brv: 1,
  fee_max_brv: 0,
  fee_fixed_brv: 1,
  default_customs_post: "",
  broker: {
    company_name: "",
    stir: "",
    license_no: "",
    declarant_name: "",
    declarant_certificate_no: "",
    phone: "",
    address: "",
    city: "",
    declarant_pinfl: "",
    email: "",
  },
};

export interface KeyCrypto {
  encrypt(plain: string): Buffer;
  decrypt(buf: Buffer): string;
  available(): boolean;
}

export class Store {
  constructor(
    private root: string,
    private crypto: KeyCrypto,
  ) {
    fs.mkdirSync(path.join(root, "cases"), { recursive: true });
  }

  // ---- cases -------------------------------------------------------------
  caseDir(id: string) {
    return path.join(this.root, "cases", id);
  }
  filesDir(id: string) {
    const d = path.join(this.caseDir(id), "files");
    fs.mkdirSync(d, { recursive: true });
    return d;
  }
  listCases(): Case[] {
    const dir = path.join(this.root, "cases");
    const out: Case[] = [];
    for (const id of fs.readdirSync(dir)) {
      const c = this.getCase(id);
      if (c) out.push(c);
    }
    return out.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }
  getCase(id: string): Case | null {
    try {
      const c = JSON.parse(fs.readFileSync(path.join(this.caseDir(id), "case.json"), "utf8")) as Case;
      // fields added in v0.2
      c.base_regime ??= c.regime === "EX10" ? "EX10" : "IM40";
      c.parent_id ??= null;
      c.original ??= null;
      c.diff ??= [];
      c.compliance ??= [];
      c.drafter ??= null;
      // v0.3
      c.exports ??= [];
      c.xml_check ??= null;
      if (c.payments) c.payments.extra_fees ??= [];
      if (c.original) c.original.payments.extra_fees ??= [];
      return c;
    } catch {
      return null;
    }
  }
  saveCase(c: Case): Case {
    c.updated_at = new Date().toISOString();
    fs.mkdirSync(this.caseDir(c.id), { recursive: true });
    const file = path.join(this.caseDir(c.id), "case.json");
    fs.writeFileSync(file + ".tmp", JSON.stringify(c, null, 1));
    fs.renameSync(file + ".tmp", file);
    return c;
  }
  newCase(init: Partial<Case>): Case {
    const now = new Date().toISOString();
    const n = this.listCases().length + 1;
    return this.saveCase({
      id: randomUUID(),
      title: init.title || `Declaration #${n}`,
      client_id: init.client_id ?? null,
      regime: init.regime ?? "IM40",
      created_at: now,
      updated_at: now,
      status: "new",
      files: [],
      messages: [],
      runs: [],
      shipment: null,
      classification: [],
      payments: null,
      declaration: null,
      issues: [],
      checklist: [],
      xml: null,
      xml_check: null,
      base_regime: init.base_regime ?? (init.regime === "EX10" ? "EX10" : "IM40"),
      parent_id: init.parent_id ?? null,
      original: init.original ?? null,
      diff: [],
      exports: [],
      drafter: null,
      compliance: [],
      overrides: {},
      demo: false,
    });
  }
  deleteCase(id: string) {
    fs.rmSync(this.caseDir(id), { recursive: true, force: true });
  }

  // ---- clients -----------------------------------------------------------
  listClients(): Client[] {
    try {
      return JSON.parse(fs.readFileSync(path.join(this.root, "clients.json"), "utf8"));
    } catch {
      return [];
    }
  }
  saveClients(list: Client[]) {
    fs.writeFileSync(path.join(this.root, "clients.json"), JSON.stringify(list, null, 1));
  }
  saveClient(c: Partial<Client> & { name: string }): Client {
    const list = this.listClients();
    const full: Client = {
      id: c.id || randomUUID(),
      name: c.name,
      stir: c.stir ?? "",
      address: c.address ?? "",
      contact: c.contact ?? "",
      notes: c.notes ?? "",
    };
    const i = list.findIndex((x) => x.id === full.id);
    if (i >= 0) list[i] = full;
    else list.push(full);
    this.saveClients(list);
    return full;
  }
  deleteClient(id: string) {
    this.saveClients(this.listClients().filter((c) => c.id !== id));
  }

  // ---- settings & key ----------------------------------------------------
  getSettings(): Settings {
    let saved: Partial<Settings> = {};
    try {
      saved = JSON.parse(fs.readFileSync(path.join(this.root, "settings.json"), "utf8"));
    } catch {}
    // v0.1 -> v0.2: old defaults (412,000 BRV, 0.2% fee) move to the PKM 55 bands.
    if (!saved.settings_version || saved.settings_version < 2) {
      if (saved.brv_uzs === 412000) delete saved.brv_uzs;
      if (saved.fee_mode === "percent" && (saved.fee_percent ?? 0.2) === 0.2) delete saved.fee_mode;
      saved.settings_version = 2;
    }
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      broker: { ...DEFAULT_SETTINGS.broker, ...(saved.broker ?? {}) },
      has_api_key: !!this.getApiKey(),
      has_plan_token: !!this.getPlanToken(),
    };
  }
  saveSettings(patch: Partial<Settings>): Settings {
    const { has_api_key: _ignored, has_plan_token: _ignored2, ...rest } = { ...this.getSettings(), ...patch };
    fs.writeFileSync(path.join(this.root, "settings.json"), JSON.stringify(rest, null, 1));
    return this.getSettings();
  }
  // ---- tariff table --------------------------------------------------------
  getTariff(): { entries: TariffEntry[]; updated: string | null } {
    try {
      return JSON.parse(fs.readFileSync(path.join(this.root, "tariff.json"), "utf8"));
    } catch {
      return { entries: [], updated: null };
    }
  }
  saveTariff(entries: TariffEntry[]) {
    fs.writeFileSync(path.join(this.root, "tariff.json"), JSON.stringify({ entries, updated: new Date().toISOString() }));
  }

  getApiKey(): string | null {
    if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
    try {
      const buf = fs.readFileSync(path.join(this.root, "key.bin"));
      return this.crypto.decrypt(buf) || null;
    } catch {
      return null;
    }
  }
  // Local test mode: the owner's Claude plan token (from `claude setup-token`), OS-encrypted like the API key.
  getPlanToken(): string | null {
    if (process.env.CLAUDE_CODE_OAUTH_TOKEN) return process.env.CLAUDE_CODE_OAUTH_TOKEN;
    try {
      return this.crypto.decrypt(fs.readFileSync(path.join(this.root, "plan-token.bin"))) || null;
    } catch {
      return null;
    }
  }
  setPlanToken(token: string | null) {
    const file = path.join(this.root, "plan-token.bin");
    if (!token) return fs.rmSync(file, { force: true });
    fs.writeFileSync(file, this.crypto.encrypt(token.trim()));
  }
  /** True when the agents can run for real (not demo): an API key, or plan mode. */
  aiReady(): boolean {
    return this.getSettings().ai_mode === "plan" || !!this.getApiKey();
  }
  setApiKey(key: string | null) {
    const file = path.join(this.root, "key.bin");
    if (!key) {
      fs.rmSync(file, { force: true });
      return;
    }
    fs.writeFileSync(file, this.crypto.encrypt(key.trim()));
  }
}
