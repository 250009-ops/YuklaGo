import { useState, type DragEvent } from "react";
import { CheckCircle2, Circle, FileImage, FileSpreadsheet, FileText, FlaskConical, KeyRound, Paperclip, Sparkles, Trash2, UploadCloud } from "lucide-react";
import type { AttachedFile, Case, Client, Settings } from "../../shared/types";
import { api } from "../lib/api";
import { Badge, Button, CommitInput, Field, Segmented, ToggleRow, cx, inputCls } from "./ui";

type Slot = "invoice" | "packing" | "transport" | "contract" | "certs" | "other";
const SLOTS: { id: Slot; label: string; required: boolean }[] = [
  { id: "invoice", label: "Commercial invoice", required: true },
  { id: "packing", label: "Packing list", required: true },
  { id: "transport", label: "Transport document (CMR / AWB / SMGS / B/L)", required: true },
  { id: "contract", label: "Foreign trade contract / IDN", required: true },
  { id: "certs", label: "Certificates / permits (ST-1, conformity)", required: false },
];

export function guessSlot(name: string): Slot {
  const n = name.toLowerCase();
  if (/invoice|inv[_\- ]|schet|hisob|счет|инвойс/.test(n)) return "invoice";
  if (/packing|pack[_\- ]?list|\bpl[_\- ]|упаков/.test(n)) return "packing";
  if (/cmr|awb|smgs|смгс|bill.?of.?lading|\bb\/?l\b|waybill|накладн|transport/.test(n)) return "transport";
  if (/contract|kontrakt|контракт|shartnoma|idn|spec/.test(n)) return "contract";
  if (/cert|st-?1|origin|sertifikat|сертиф|conformity|permit|licen/.test(n)) return "certs";
  return "other";
}

const fileIcon = (f: AttachedFile) => (f.kind === "image" ? FileImage : f.kind === "spreadsheet" ? FileSpreadsheet : FileText);
const readable = (f: AttachedFile) => f.kind !== "unsupported";

export function CaseSetup({
  c,
  clients,
  settings,
  busy,
  onUpdate,
  onPick,
  onDrop,
  onRemove,
  onSamples,
  onRun,
  onCancel,
  onOpenSettings,
}: {
  c: Case;
  clients: Client[];
  settings: Settings | null;
  busy: boolean;
  onUpdate: (patch: Parameters<ReturnType<typeof api>["updateCase"]>[1]) => void;
  onPick: () => void;
  onDrop: (files: File[]) => void;
  onRemove: (id: string) => void;
  onSamples: () => void;
  onRun: () => void;
  onCancel: () => void;
  onOpenSettings: () => void;
}) {
  const [drag, setDrag] = useState(false);
  const o = c.overrides;
  const setO = (patch: Partial<Case["overrides"]>) => onUpdate({ overrides: { ...o, ...patch } });
  const bySlot = (s: Slot) => c.files.filter((f) => guessSlot(f.name) === s);
  const missing = SLOTS.filter((s) => s.required && bySlot(s.id).length === 0);
  const unreadable = c.files.filter((f) => !readable(f)).length;
  const ready = c.files.length > 0 && !busy;
  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) onDrop(files);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-[960px] grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 px-6 py-6">
          {/* Left: case parameters */}
          <div>
            <h2 className="text-[15px] font-semibold">Case parameters</h2>
            <p className="mt-0.5 text-[12px] text-ink-400">Set these before extraction so the agents pick the right rules.</p>
            <div className="mt-4 space-y-4">
              <Field label="Case name">
                <CommitInput value={c.title} onCommit={(v) => v && onUpdate({ title: v })} />
              </Field>
              <Field label="Regime">
                <div>
                  <Segmented
                    value={c.regime === "EX10" ? "EX10" : "IM40"}
                    onChange={(v) => onUpdate({ regime: v })}
                    options={[
                      { id: "IM40", label: "IM-40 Import" },
                      { id: "EX10", label: "EX-10 Export" },
                    ]}
                  />
                </div>
              </Field>
              <Field label={c.regime === "EX10" ? "Client (exporter)" : "Client (importer)"}>
                <select value={c.client_id ?? ""} onChange={(e) => onUpdate({ client_id: e.target.value || null })} className={inputCls}>
                  <option value="">Take from documents</option>
                  {clients.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Contract IDN (optional)" hint="E-Contract registration number; overrides what the agents read.">
                <CommitInput value={o.contract_idn ?? ""} placeholder="e.g. 0123456789" className="font-mono" onCommit={(v) => setO({ contract_idn: v })} />
              </Field>
              <div>
                <div className="mb-1 text-[12px] font-medium text-ink-300">Filing flags</div>
                <div className="divide-y divide-ink-800 rounded-lg border border-ink-800 bg-ink-900 px-3">
                  <ToggleRow title="Preliminary declaration" sub="Declared before goods reach the border: 20% discount on the clearance fee (PKM 55)." checked={!!o.preliminary} onChange={(v) => setO({ preliminary: v })} />
                  <ToggleRow title="After-hours / off-site clearance" sub="Adds 25% BRV, Box 47 code 12 (PKM 55, item 3a)." checked={!!o.after_hours} onChange={(v) => setO({ after_hours: v })} />
                  <ToggleRow title="Processing / transit" sub="Fee 25% BRV under code 11 instead of the regular fee bands (PKM 55, item 1b)." checked={!!o.transit_processing} onChange={(v) => setO({ transit_processing: v })} />
                </div>
              </div>
            </div>
          </div>

          {/* Right: documents */}
          <div>
            <h2 className="text-[15px] font-semibold">Shipment documents</h2>
            <p className="mt-0.5 text-[12px] text-ink-400">PDF, scans, Excel, Word or text. Each file is sorted into the checklist by its name; the agents read all of them.</p>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={handleDrop}
              onClick={onPick}
              className={cx(
                "mt-4 flex h-28 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed text-center transition-colors",
                drag ? "border-brand-500 bg-brand-50" : "border-ink-700 bg-ink-900 hover:border-ink-600 hover:bg-ink-850",
              )}
            >
              <UploadCloud size={22} className="text-ink-400" />
              <div className="mt-1.5 text-[13px] font-medium text-ink-200">Drop files here or click to browse</div>
              <div className="text-[11.5px] text-ink-400">Invoice, packing list, CMR/AWB, contract, certificates</div>
            </div>
            <div className="mt-3 overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
              {[...SLOTS, ...(bySlot("other").length ? [{ id: "other" as Slot, label: "Other documents", required: false }] : [])].map((s) => {
                const files = bySlot(s.id);
                return (
                  <div key={s.id} className="border-b border-ink-800 last:border-0">
                    <div className="flex h-9 items-center gap-2 px-3">
                      {files.length ? <CheckCircle2 size={15} className="text-emerald-600" /> : <Circle size={15} className={s.required ? "text-ink-600" : "text-ink-700"} />}
                      <span className={cx("text-[13px]", files.length ? "text-ink-100" : "text-ink-300")}>{s.label}</span>
                      {!s.required && <span className="text-[11px] text-ink-400">optional</span>}
                    </div>
                    {files.map((f) => {
                      const Icon = fileIcon(f);
                      return (
                        <div key={f.id} className="group flex h-9 items-center gap-2 border-t border-ink-800 bg-ink-850 pr-2 pl-9">
                          <Icon size={14} className="text-ink-400" />
                          <button className="min-w-0 truncate text-left text-[12.5px] text-ink-200 hover:underline" onClick={() => api().openFile(c.id, f.id)}>
                            {f.name}
                          </button>
                          <span className="font-mono text-[11px] text-ink-400 uppercase">{f.kind === "spreadsheet" ? "xls" : f.kind}</span>
                          <span className="font-mono text-[11px] text-ink-400 tnum">{f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`}</span>
                          <span className="ml-auto">{readable(f) ? <Badge tone="green">{f.kind === "image" || f.kind === "pdf" ? "OCR ready" : "Text ready"}</Badge> : <Badge tone="red">Unsupported</Badge>}</span>
                          <button className="rounded p-1 text-ink-400 hover:bg-rose-50 hover:text-rose-700" title="Remove" onClick={() => onRemove(f.id)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-2 text-[12px]">
              <button onClick={onSamples} className="inline-flex items-center gap-1.5 text-brand-300 hover:underline">
                <FlaskConical size={13} /> Try sample documents
              </button>
              {settings && !settings.has_api_key && settings.ai_mode !== "plan" && (
                <button onClick={onOpenSettings} className="ml-auto inline-flex items-center gap-1 text-amber-700 hover:underline">
                  <KeyRound size={12} /> No API key: samples run in demo mode
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="flex h-12 shrink-0 items-center gap-3 border-t border-ink-800 bg-ink-900 px-6">
        <div className="text-[12.5px] text-ink-300">
          <span className="font-medium text-ink-100 tnum">{c.files.length}</span> document{c.files.length === 1 ? "" : "s"} attached
          {c.files.length > 0 && (missing.length ? <span className="text-amber-700"> · missing: {missing.map((m) => m.label.split(" (")[0].toLowerCase()).join(", ")}</span> : <span className="text-emerald-700"> · ready for extraction</span>)}
          {unreadable > 0 && <span className="text-rose-700"> · {unreadable} unsupported</span>}
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="subtle" onClick={onPick}>
            <Paperclip size={14} /> Add files
          </Button>
          <Button variant="primary" disabled={!ready} onClick={onRun}>
            <Sparkles size={14} /> Extract &amp; build draft
          </Button>
        </div>
      </div>
    </div>
  );
}
