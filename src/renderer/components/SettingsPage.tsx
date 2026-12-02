import { useState, type ReactNode } from "react";
import { BookOpen, CheckCircle2, ChevronRight, ExternalLink, KeyRound, Lock, Plus, Trash2, Unlock, XCircle } from "lucide-react";
import type { Settings } from "../../shared/types";
import { api, errorText, fmt } from "../lib/api";
import { PageHeader } from "./Shell";
import { METHODS } from "./Workbench";
import { BOX44_DOCS, KTD_BOX_A_SPECIAL, KTD_CHANGE_CODES, KTD_PAYMENT_EFFECT_CODES, TRANSACTION_NATURE } from "../../main/knowledge/reference";
import { Badge, Button, Field, Segmented, ToggleRow, cx, inputCls } from "./ui";
import { setLanguage, type Lang } from "../lib/i18n";

const MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", note: "Recommended" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", note: "Faster, lower cost" },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2", note: "Most capable, highest cost" },
];

const SOURCES: [string, string][] = [
  ["Decree УП-115 (23.06.2026) · BRV 440,000 from 01.09.2026", "https://lex.uz/uz/docs/8283680"],
  ["PKM No. 55 (31.01.2025) · customs fee rates", "https://lex.uz/docs/-7357270"],
  ["Instruction No. 2773 · filling the GTD (Annex 13: payment codes)", "https://lex.uz/docs/2924953"],
  ["SCC resolution 01-02/15-35 (reg. 2773-6) · payment codes", "https://lex.uz/docs/5527757"],
  ["Amendment 2773-15 (22.07.2026)", "https://www.lex.uz/uz/docs/8344988"],
  ["Customs Code", "https://lex.uz/docs/-2876354"],
  ["Customs payments (customs.uz)", "https://customs.uz/en/page/bozhhona-tolovlari"],
  ["E-Contract", "https://contract.customs.uz/"],
  ["ED1 personal cabinet", "https://ed1.customs.uz/"],
  ["Single Window (permits)", "https://singlewindow.uz/"],
];

const CODES: [string, string][] = [
  ["10", "Customs clearance fee"],
  ["11", "Clearance fee, processing / transit"],
  ["12", "Clearance fee outside working hours"],
  ["20", "Import customs duty"],
  ["25", "Export customs duty"],
  ["27", "Excise tax, imported goods"],
  ["28", "Excise tax, exported goods"],
  ["29", "Value added tax"],
  ["43", "Fee for amending the GTD (KTD)"],
  ["79", "Recycling fee"],
];

const PKM55: Settings["fee_tiers"] = [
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

const NAV: { id: string; label: string; group: string }[] = [
  { id: "base", label: "Base parameters", group: "Payment rules" },
  { id: "fees", label: "Fee bands (PKM 55)", group: "Payment rules" },
  { id: "special", label: "Special fees & discounts", group: "Payment rules" },
  { id: "codes", label: "Code tables", group: "Payment rules" },
  { id: "language", label: "Language", group: "App" },
  { id: "ai", label: "AI & API key", group: "App" },
  { id: "broker", label: "Broker profile", group: "App" },
  { id: "sources", label: "Legal sources", group: "App" },
];

export function SettingsPage({ settings, section, go, onSaved }: { settings: Settings; section: string; go: (s: string) => void; onSaved: (s: Settings) => void; onTariffChanged?: () => void }) {
  const [s, setS] = useState(settings);
  const [brvLocked, setBrvLocked] = useState(true);
  const dirty = JSON.stringify({ ...s, has_api_key: 0 }) !== JSON.stringify({ ...settings, has_api_key: 0 });
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }));
  const setBroker = (k: keyof Settings["broker"], v: string) => setS((x) => ({ ...x, broker: { ...x.broker, [k]: v } }));
  const num = (v: string) => (v.trim() === "" ? 0 : Number(v));
  const sec = NAV.find((n) => n.id === section) ?? NAV[0];
  const save = async () => {
    const next = await api().saveSettings(s);
    setS(next);
    onSaved(next);
    setBrvLocked(true);
  };

  let lastGroup = "";
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <PageHeader crumbs={["Settings", sec.label]} />
      <div className="flex min-h-0 flex-1">
        <nav className="w-[200px] shrink-0 border-r border-ink-800 bg-ink-900 py-3">
          {NAV.map((n) => {
            const head = n.group !== lastGroup;
            lastGroup = n.group;
            return (
              <div key={n.id}>
                {head && <div className="px-4 pt-2 pb-1 text-[11px] font-medium tracking-wide text-ink-400 uppercase">{n.group}</div>}
                <button
                  onClick={() => go(n.id)}
                  className={cx("relative flex h-8 w-full items-center px-4 text-left text-[12.5px]", n.id === sec.id ? "font-medium text-ink-100" : "text-ink-300 hover:text-ink-100")}
                >
                  {n.id === sec.id && <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-full bg-brand-500" />}
                  {n.label}
                  {n.id === "ai" && !s.has_api_key && s.ai_mode !== "plan" && <span className="ml-auto size-1.5 rounded-full bg-amber-400" />}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="max-w-[780px] px-8 py-6">
              {sec.id === "base" && (
                <>
                  <Group title="Base calculation amount (BRV / BHM)" sub="Used for every fee expressed in BRV.">
                    <div className="flex items-center gap-4 rounded-lg border border-ink-800 bg-ink-900 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {brvLocked ? (
                            <span className="font-mono text-[20px] font-semibold tnum">{fmt(s.brv_uzs, 0)}</span>
                          ) : (
                            <input autoFocus type="number" className={cx(inputCls, "h-9 !w-44 text-right font-mono text-[15px]")} value={s.brv_uzs} onChange={(e) => set("brv_uzs", num(e.target.value))} />
                          )}
                          <span className="text-[13px] text-ink-400">UZS</span>
                          {s.brv_uzs === 440000 ? <Badge tone="green">Matches УП-115</Badge> : <Badge tone="amber">Differs from УП-115 (440,000)</Badge>}
                        </div>
                        <div className="mt-1 grid grid-cols-2 gap-x-6 text-[12px] text-ink-400">
                          <span>
                            Effective <span className="font-mono text-ink-200">01.09.2026</span>
                          </span>
                          <span>
                            Legal reference <span className="text-ink-200">Decree УП-115 of 23.06.2026, cl. II.3(б)(ii)</span>
                          </span>
                        </div>
                      </div>
                      <Button size="sm" onClick={() => setBrvLocked((v) => !v)}>
                        {brvLocked ? <Lock size={12} /> : <Unlock size={12} />} {brvLocked ? "Edit" : "Lock"}
                      </Button>
                    </div>
                  </Group>
                  <Group title="Rates">
                    <div className="grid grid-cols-3 gap-3">
                      <Field label="VAT, %" hint="Tax Code. Applied to customs value + duty + excise.">
                        <input type="number" className={cx(inputCls, "h-9 text-right font-mono")} value={s.vat_rate_pct} onChange={(e) => set("vat_rate_pct", num(e.target.value))} />
                      </Field>
                      <Field label="Non-MFN duty multiplier" hint="Goods from countries without MFN treatment.">
                        <input type="number" step="0.5" className={cx(inputCls, "h-9 text-right font-mono")} value={s.non_mfn_multiplier} onChange={(e) => set("non_mfn_multiplier", num(e.target.value))} />
                      </Field>
                      <Field label="Default customs post (Box 29)" hint="Appendix 4 code; change per case.">
                        <input className={cx(inputCls, "h-9 font-mono")} value={s.default_customs_post} onChange={(e) => set("default_customs_post", e.target.value)} />
                      </Field>
                    </div>
                  </Group>
                </>
              )}

              {sec.id === "fees" && (
                <>
                  <Group title="Clearance fee rule">
                    <select className={cx(inputCls, "h-9 !w-80")} value={s.fee_mode} onChange={(e) => set("fee_mode", e.target.value as Settings["fee_mode"])}>
                      <option value="tiered">PKM No. 55 bands by customs value (USD)</option>
                      <option value="percent">% of customs value (custom)</option>
                      <option value="fixed_brv">Fixed amount in BRV (custom)</option>
                    </select>
                  </Group>
                  {s.fee_mode === "tiered" && (
                    <Group
                      title="Fee bands"
                      sub="PKM No. 55 of 31.01.2025, Annex 1, item 1a. Bands are by total customs value in USD; the amount is a multiple of BRV."
                      right={
                        <Button size="sm" variant="ghost" onClick={() => set("fee_tiers", PKM55)}>
                          Reset to PKM 55
                        </Button>
                      }
                    >
                      <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
                        <table className="w-full text-[12.5px]">
                          <thead className="bg-ink-750 text-[11.5px] text-ink-400">
                            <tr className="h-8">
                              <th className="px-3 text-right font-medium">From, USD</th>
                              <th className="px-2 text-right font-medium">To, USD</th>
                              <th className="px-2 text-right font-medium">Fee, × BRV</th>
                              <th className="px-3 text-right font-medium">Computed, UZS</th>
                              <th className="w-10" />
                            </tr>
                          </thead>
                          <tbody>
                            {s.fee_tiers.map((t, i) => {
                              const from = i === 0 ? 0 : s.fee_tiers[i - 1].up_to_usd;
                              return (
                                <tr key={i} className="h-10 border-t border-ink-800">
                                  <td className="px-3 text-right font-mono text-[12px] text-ink-400 tnum">{from == null ? "—" : `> ${fmt(from, 0)}`}</td>
                                  <td className="px-2">
                                    <input
                                      className={cx(inputCls, "ml-auto block !w-36 text-right font-mono")}
                                      value={t.up_to_usd ?? ""}
                                      placeholder="and above"
                                      onChange={(e) => set("fee_tiers", s.fee_tiers.map((x, j) => (j === i ? { ...x, up_to_usd: e.target.value.trim() === "" ? null : Number(e.target.value) } : x)))}
                                    />
                                  </td>
                                  <td className="px-2">
                                    <input
                                      type="number"
                                      step="0.5"
                                      className={cx(inputCls, "ml-auto block !w-24 text-right font-mono")}
                                      value={t.brv}
                                      onChange={(e) => set("fee_tiers", s.fee_tiers.map((x, j) => (j === i ? { ...x, brv: num(e.target.value) } : x)))}
                                    />
                                  </td>
                                  <td className="px-3 text-right font-mono text-[12px] text-ink-100 tnum">{fmt(t.brv * s.brv_uzs, 0)}</td>
                                  <td className="pr-2 text-right">
                                    <button className="rounded p-1 text-ink-400 hover:bg-rose-50 hover:text-rose-700" title="Remove band" onClick={() => set("fee_tiers", s.fee_tiers.filter((_, j) => j !== i))}>
                                      <Trash2 size={13} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        <button className="flex h-9 w-full items-center gap-1.5 border-t border-ink-800 px-3 text-[12px] text-brand-300 hover:bg-ink-850" onClick={() => set("fee_tiers", [...s.fee_tiers, { up_to_usd: null, brv: 0 }])}>
                          <Plus size={12} /> Add band
                        </button>
                      </div>
                    </Group>
                  )}
                  {s.fee_mode === "percent" && (
                    <Group title="Percentage rule">
                      <div className="grid grid-cols-3 gap-3">
                        <Field label="Fee, % of customs value">
                          <input type="number" step="0.01" className={cx(inputCls, "h-9 text-right font-mono")} value={s.fee_percent} onChange={(e) => set("fee_percent", num(e.target.value))} />
                        </Field>
                        <Field label="Minimum, BRV">
                          <input type="number" className={cx(inputCls, "h-9 text-right font-mono")} value={s.fee_min_brv} onChange={(e) => set("fee_min_brv", num(e.target.value))} />
                        </Field>
                        <Field label="Maximum, BRV" hint="0 = no cap">
                          <input type="number" className={cx(inputCls, "h-9 text-right font-mono")} value={s.fee_max_brv} onChange={(e) => set("fee_max_brv", num(e.target.value))} />
                        </Field>
                      </div>
                    </Group>
                  )}
                  {s.fee_mode === "fixed_brv" && (
                    <Group title="Fixed rule">
                      <Field label="Fee, BRV per declaration">
                        <input type="number" step="0.1" className={cx(inputCls, "h-9 !w-40 text-right font-mono")} value={s.fee_fixed_brv} onChange={(e) => set("fee_fixed_brv", num(e.target.value))} />
                      </Field>
                    </Group>
                  )}
                </>
              )}

              {sec.id === "special" && (
                <Group title="Special fees & discounts" sub="PKM No. 55, Annex 1. Amounts in BRV; the UZS preview uses the current BRV.">
                  <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
                    <table className="w-full text-[12.5px]">
                      <thead className="bg-ink-750 text-[11.5px] text-ink-400">
                        <tr className="h-8">
                          <th className="px-3 text-left font-medium">Fee</th>
                          <th className="w-16 px-2 text-left font-medium">Code</th>
                          <th className="px-2 text-left font-medium">Legal basis</th>
                          <th className="w-28 px-2 text-right font-medium">× BRV</th>
                          <th className="w-32 px-3 text-right font-medium">UZS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(
                          [
                            ["KTD / BDT correction", "43", "Item 2", "fee_ktd_brv"],
                            ["Processing / transit declaration", "11", "Item 1b", "fee_transit_processing_brv"],
                            ["Outside working hours / off-site", "12", "Item 3a", "fee_after_hours_brv"],
                          ] as const
                        ).map(([label, code, basis, key]) => (
                          <tr key={key} className="h-10 border-t border-ink-800">
                            <td className="px-3 text-ink-100">{label}</td>
                            <td className="px-2 font-mono text-[12px] text-ink-300">{code}</td>
                            <td className="px-2 text-ink-400">{basis}</td>
                            <td className="px-2">
                              <input type="number" step="0.05" className={cx(inputCls, "ml-auto block !w-24 text-right font-mono")} value={s[key]} onChange={(e) => set(key, num(e.target.value))} />
                            </td>
                            <td className="px-3 text-right font-mono text-[12px] tnum">{fmt(s[key] * s.brv_uzs, 0)}</td>
                          </tr>
                        ))}
                        <tr className="h-10 border-t border-ink-800">
                          <td className="px-3 text-ink-100">Preliminary declaration discount</td>
                          <td className="px-2 font-mono text-[12px] text-ink-300">10</td>
                          <td className="px-2 text-ink-400">Annex 1 footnote</td>
                          <td className="px-2">
                            <div className="flex items-center justify-end gap-1">
                              <input type="number" className={cx(inputCls, "!w-20 text-right font-mono")} value={s.fee_preliminary_discount_pct} onChange={(e) => set("fee_preliminary_discount_pct", num(e.target.value))} />
                              <span className="text-ink-400">%</span>
                            </div>
                          </td>
                          <td className="px-3 text-right text-[12px] text-ink-400">of the fee</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </Group>
              )}

              {sec.id === "codes" && (
                <>
                  <Group title="Box 47 payment type codes" sub="Instruction No. 2773, Annex 13 (classifier of customs payments).">
                    <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
                      {CODES.map(([c, n]) => (
                        <div key={c} className="flex h-9 items-center gap-3 border-t border-ink-800 px-3 text-[12.5px] first:border-t-0">
                          <span className="w-8 font-mono text-[12px] text-ink-100">{c}</span>
                          <span className="text-ink-200">{n}</span>
                          <Badge tone="green" className="ml-auto">
                            Annex 13
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </Group>
                  <Group title="Box 24 transaction nature" sub="Annex 9 to Instruction 2773, replaced by Order 2773-11 of 07.04.2025 (lex.uz/docs/-7467403). Two digits, as the customs XML spec requires.">
                    <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
                      {Object.entries(TRANSACTION_NATURE).sort(([a], [b]) => a.localeCompare(b)).map(([c, n]) => (
                        <div key={c} className="flex h-9 items-center gap-3 border-t border-ink-800 px-3 text-[12.5px] first:border-t-0">
                          <span className="w-8 font-mono text-[12px] text-ink-100">{c}</span>
                          <span className="text-ink-200">{n}</span>
                          <Badge tone="green" className="ml-auto">
                            Annex 9
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </Group>
                  <Group title="Box 44 document codes" sub="Annex 12 to Instruction 2773, replaced by Order 2773-9 of 14.07.2023 (lex.uz/ru/docs/6535498). All 116 rows. The number goes to XML P4T9, the letter code to P6T9.">
                    <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
                      {BOX44_DOCS.map((d) => (
                        <div key={d.no} className="flex h-9 items-center gap-3 border-t border-ink-800 px-3 text-[12.5px] first:border-t-0">
                          <span className="w-8 font-mono text-[12px] text-ink-100">{d.no}</span>
                          <span className="w-24 shrink-0 font-mono text-[12px] text-ink-300">{d.code}</span>
                          <span className="truncate text-ink-200">{d.name}</span>
                          <Badge tone="green" className="ml-auto shrink-0">
                            Annex 12
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </Group>
                  <Group title="KTD Box 10 and Box A codes" sub="Regulation 3220, item 85 (lex.uz/docs/4733026). Box 10 left part goes to XML P230T1, right part to P231T1.">
                    <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
                      {(
                        [
                          ...Object.entries(KTD_CHANGE_CODES).map(([c, n]) => ["Box 10 left", c, n]),
                          ...Object.entries(KTD_PAYMENT_EFFECT_CODES).map(([c, n]) => ["Box 10 right", c, n]),
                          ...Object.entries(KTD_BOX_A_SPECIAL).map(([c, n]) => ["Box A", c, n]),
                        ] as [string, string, string][]
                      ).map(([g, c, n]) => (
                        <div key={g + c} className="flex h-9 items-center gap-3 border-t border-ink-800 px-3 text-[12.5px] first:border-t-0">
                          <span className="w-24 shrink-0 text-[11.5px] text-ink-400">{g}</span>
                          <span className="w-8 font-mono text-[12px] text-ink-100">{c}</span>
                          <span className="truncate text-ink-200">{n}</span>
                          <Badge tone="green" className="ml-auto shrink-0">
                            Reg. 3220
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </Group>
                  <Group title="Payment method codes (СП)" sub="List provided by your firm. Not found in the readable text of Instruction 2773, so kept as broker-confirmed.">
                    <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
                      {Object.entries(METHODS).map(([c, n]) => (
                        <div key={c} className="flex h-9 items-center gap-3 border-t border-ink-800 px-3 text-[12.5px] first:border-t-0">
                          <span className="w-8 font-mono text-[12px] text-ink-100">{c}</span>
                          <span className="text-ink-200">{n}</span>
                          <Badge tone={c === "РП" ? "neutral" : "blue"} className="ml-auto">
                            {c === "РП" ? "legacy" : "Broker confirmed"}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </Group>
                </>
              )}

              {sec.id === "language" && (
                <Group title="Interface language" sub="Applies at once to every screen. Agent reports follow the same language.">
                  <Segmented<Lang>
                    value={s.language}
                    options={[
                      { id: "uz", label: <span data-no-i18n>O‘zbekcha</span> },
                      { id: "ru", label: <span data-no-i18n>Русский</span> },
                      { id: "en", label: <span data-no-i18n>English</span> },
                    ]}
                    onChange={async (language) => {
                      setLanguage(language);
                      setS((x) => ({ ...x, language }));
                      const next = await api().saveSettings({ ...settings, language });
                      onSaved(next);
                    }}
                  />
                </Group>
              )}
              {sec.id === "ai" && <AiSection s={s} setS={setS} set={set} onSaved={onSaved} />}

              {sec.id === "broker" && (
                <Group title="Broker profile" sub="Used for Box 14 (declarant / customs broker), Box 54 and the declarant fields of the GTDXML export.">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    {(
                      [
                        ["company_name", "Broker company", '"…" MChJ'],
                        ["stir", "Company STIR", "9 digits"],
                        ["license_no", "Customs broker licence No.", ""],
                        ["phone", "Phone", ""],
                        ["declarant_name", "Declarant full name", ""],
                        ["declarant_certificate_no", "Declarant qualification certificate No.", ""],
                        ["declarant_pinfl", "Declarant PINFL", "14 digits"],
                        ["address", "Company address", ""],
                        ["city", "Place of filling (city)", "Tashkent"],
                        ["email", "Email", ""],
                      ] as const
                    ).map(([k, label, ph]) => (
                      <Field key={k} label={label}>
                        <input className={cx(inputCls, "h-9", (k === "stir" || k === "declarant_pinfl") && "font-mono")} value={s.broker[k] ?? ""} placeholder={ph} onChange={(e) => setBroker(k, e.target.value)} />
                      </Field>
                    ))}
                  </div>
                </Group>
              )}

              {sec.id === "sources" && (
                <Group title="Legal sources" sub="The agents are told to follow these. They are not yet indexed into a local legal database.">
                  <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
                    {SOURCES.map(([label, url]) => (
                      <button key={url} onClick={() => api().openExternal(url)} className="flex h-10 w-full items-center gap-2.5 border-t border-ink-800 px-3 text-left text-[12.5px] first:border-t-0 hover:bg-ink-850">
                        <BookOpen size={14} className="text-ink-400" />
                        <span className="flex-1 text-ink-100">{label}</span>
                        <span className="truncate font-mono text-[11px] text-ink-400">{url.replace(/^https:\/\/(www\.)?/, "")}</span>
                        <ExternalLink size={12} className="text-ink-400" />
                      </button>
                    ))}
                  </div>
                </Group>
              )}
            </div>
          </div>
          {dirty && (
            <div className="flex h-12 shrink-0 items-center gap-2 border-t border-ink-800 bg-ink-900 px-8">
              <span className="text-[12.5px] text-ink-300">Unsaved changes</span>
              <Button variant="ghost" className="ml-auto" onClick={() => setS(settings)}>
                Discard
              </Button>
              <Button variant="primary" onClick={save}>
                Save changes
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Group({ title, sub, right, children }: { title: string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-ink-800 py-5 first:pt-0 last:border-0">
      <div className="mb-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-semibold text-ink-100">{title}</h3>
          {sub && <p className="mt-0.5 text-[12.5px] text-ink-400">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

function AiSection({ s, setS, set, onSaved }: { s: Settings; setS: (f: (x: Settings) => Settings) => void; set: <K extends keyof Settings>(k: K, v: Settings[K]) => void; onSaved: (s: Settings) => void }) {
  const [key, setKey] = useState("");
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const runTest = async () => {
    setTesting(true);
    setTest(await api().testApiKey());
    setTesting(false);
  };
  const saveKey = async (k: string | null) => {
    try {
      const next = await api().setApiKey(k);
      setS((x) => ({ ...x, has_api_key: next.has_api_key }));
      onSaved(next);
      setKey("");
      setTest(null);
      if (k) await runTest();
    } catch (e) {
      setTest({ ok: false, message: errorText(e) });
    }
  };
  const [token, setToken] = useState("");
  const [adv, setAdv] = useState(s.ai_mode === "plan");
  const savePlanToken = async (t: string | null) => {
    try {
      const next = await api().setPlanToken(t);
      setS((x) => ({ ...x, has_plan_token: next.has_plan_token }));
      onSaved(next);
      setToken("");
    } catch (e) {
      setTest({ ok: false, message: errorText(e) });
    }
  };
  return (
    <>
      <Group title="Anthropic API key" sub="Stored encrypted on this computer (Windows DPAPI). Documents are sent only to the Anthropic API for processing.">
        <div className="flex items-center gap-2">
          <KeyRound size={15} className="text-ink-400" />
          {s.has_api_key ? <Badge tone="green">Saved</Badge> : <Badge tone="amber">Missing</Badge>}
          <a className="ml-auto text-[12px] text-brand-300 hover:underline" href="#" onClick={(e) => { e.preventDefault(); api().openExternal("https://console.anthropic.com/settings/keys"); }}>
            Get a key at console.anthropic.com
          </a>
        </div>
        <div className="mt-2 flex gap-2">
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={s.has_api_key ? "Saved. Paste a new key to replace it" : "sk-ant-…"} className={cx(inputCls, "h-9 font-mono")} />
          <Button variant="primary" className="h-9" disabled={!key.trim()} onClick={() => saveKey(key)}>
            Save key
          </Button>
          {s.has_api_key && (
            <Button className="h-9" onClick={runTest}>
              {testing ? "Testing…" : "Test"}
            </Button>
          )}
          {s.has_api_key && (
            <Button variant="danger" className="h-9" onClick={() => saveKey(null)}>
              Remove
            </Button>
          )}
        </div>
        {test && (
          <div className={cx("mt-2 flex items-center gap-1.5 text-[12px]", test.ok ? "text-emerald-700" : "text-rose-700")}>
            {test.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />} {test.message}
          </div>
        )}
      </Group>
      <div className="mb-6 rounded-lg border border-ink-800">
        <button onClick={() => setAdv((v) => !v)} className="flex h-10 w-full items-center gap-2 px-3 text-left text-[12.5px] font-medium text-ink-200 hover:bg-ink-750">
          <ChevronRight size={14} className={cx("text-ink-400 transition-transform", adv && "rotate-90")} />
          Advanced (developer)
          <span className="ml-auto text-[11.5px] font-normal text-ink-400">Model, reasoning, web search, local test mode</span>
        </button>
        {adv && (
          <div className="border-t border-ink-800 px-4 pt-4">
      <Group title="How the agents reach Claude" sub="Local test mode uses your own Claude plan through the Claude Code app on this computer. It is for your own testing only; use an API key for real work.">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mode">
            <select value={s.ai_mode} onChange={(e) => set("ai_mode", e.target.value as Settings["ai_mode"])} className={cx(inputCls, "h-9")}>
              <option value="api">Anthropic API key (default)</option>
              <option value="plan">Local test mode · my Claude plan</option>
            </select>
          </Field>
          <Field label="Faster model for simple steps" hint="Reading documents, compliance, drafting and the final review. HS classification keeps the main model.">
            <select value={s.fast_model} onChange={(e) => set("fast_model", e.target.value)} className={cx(inputCls, "h-9")}>
              <option value="">Same as main model</option>
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {s.ai_mode === "plan" && (
          <>
            <div className="mt-3 flex items-center gap-2 text-[12px] text-ink-400">
              <KeyRound size={15} />
              Claude plan token {s.has_plan_token ? <Badge tone="green">Saved</Badge> : <Badge tone="amber">Not saved · uses Claude Code's own sign-in</Badge>}
            </div>
            <div className="mt-2 flex gap-2">
              <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder={s.has_plan_token ? "Saved. Paste a new token to replace it" : "Token from `claude setup-token`"} className={cx(inputCls, "h-9 font-mono")} />
              <Button variant="primary" className="h-9" disabled={!token.trim()} onClick={() => savePlanToken(token)}>
                Save token
              </Button>
              <Button className="h-9" onClick={runTest}>
                {testing ? "Testing…" : "Test"}
              </Button>
              {s.has_plan_token && (
                <Button variant="danger" className="h-9" onClick={() => savePlanToken(null)}>
                  Remove
                </Button>
              )}
            </div>
            {test && (
              <div className={cx("mt-2 flex items-center gap-1.5 text-[12px]", test.ok ? "text-emerald-700" : "text-rose-700")}>
                {test.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />} {test.message}
              </div>
            )}
          </>
        )}
      </Group>
      <Group title="Model">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Model">
            <select value={s.model} onChange={(e) => set("model", e.target.value)} className={cx(inputCls, "h-9")}>
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} · {m.note}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Reasoning effort" hint="Higher is more careful and slower.">
            <select value={s.effort} onChange={(e) => set("effort", e.target.value as Settings["effort"])} className={cx(inputCls, "h-9")}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High (recommended)</option>
              <option value="xhigh">Extra high</option>
              <option value="max">Max</option>
            </select>
          </Field>
        </div>
        <div className="mt-2 rounded-lg border border-ink-800 bg-ink-900 px-3">
          <ToggleRow title="Let agents search the web to check HS codes and duty rates" sub="Uses Claude's web search (atb.uz, customs.uz, lex.uz). Adds a little cost per run." checked={s.web_research} onChange={(v) => set("web_research", v)} />
        </div>
      </Group>
          </div>
        )}
      </div>
    </>
  );
}
