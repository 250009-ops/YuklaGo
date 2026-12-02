import { useEffect, useState, type DragEvent } from "react";
import { AlertTriangle, CheckCircle2, Download, Search, UploadCloud } from "lucide-react";
import type { TariffEntry, TariffPreview } from "../../shared/types";
import { api, errorText } from "../lib/api";
import { PageHeader } from "./Shell";
import { Badge, Button, cx, inputCls } from "./ui";

export function useTariffInfo(dep?: unknown) {
  const [info, setInfo] = useState<{ count: number; updated: string | null } | null>(null);
  const refresh = () => api().tariffInfo().then(setInfo).catch(() => setInfo(null));
  useEffect(() => {
    refresh();
  }, [dep]); // eslint-disable-line react-hooks/exhaustive-deps
  return { info, refresh };
}

const fmtPct = (v: number | null) => (v == null ? "—" : `${v}%`);
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function TariffImport({ onChanged }: { onChanged?: () => void }) {
  const { info, refresh } = useTariffInfo();
  const [preview, setPreview] = useState<TariffPreview | null>(null);
  const [drag, setDrag] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async (src: { text: string; name: string } | null) => {
    setMsg(null);
    try {
      const p = await api().previewTariff(src);
      if (p) setPreview(p);
    } catch (e) {
      setMsg({ text: errorText(e), ok: false });
    }
  };
  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files[0];
    if (f) load({ text: await f.text(), name: f.name });
  };

  return (
    <div className="space-y-3">
      <div className="flex h-10 items-center gap-2 rounded-lg border border-ink-800 bg-ink-900 px-3 text-[12.5px]">
        <span className="text-ink-400">Status:</span>
        {info && info.count > 0 ? (
          <>
            <Badge tone="green">Loaded</Badge>
            <span className="text-ink-200 tnum">
              {info.count.toLocaleString("en-US")} TN VED codes{info.updated ? ` · imported ${fmtDate(info.updated)}` : ""}
            </span>
          </>
        ) : (
          <>
            <Badge tone="amber">Empty</Badge>
            <span className="text-ink-300">Duty rates come from AI estimates until you import the table.</span>
          </>
        )}
        <Button size="sm" variant="ghost" className="ml-auto" onClick={async () => {
          const p = await api().exportTariffTemplate();
          if (p) setMsg({ text: `Template saved to ${p}`, ok: true });
        }}>
          <Download size={13} /> Sample CSV template
        </Button>
      </div>

      {!preview && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          onClick={() => load(null)}
          className={cx("flex h-28 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed text-center", drag ? "border-brand-500 bg-brand-50" : "border-ink-700 bg-ink-900 hover:bg-ink-850")}
        >
          <UploadCloud size={20} className="text-ink-400" />
          <div className="mt-1.5 text-[13px] font-medium text-ink-200">Drop the tariff CSV here or click to choose</div>
          <div className="mt-0.5 font-mono text-[11px] text-ink-400">tn_ved_code; duty_rate_pct; excise_rate; export_duty_pct; effective_date; note</div>
        </div>
      )}

      {preview && (
        <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
          <div className="flex h-10 items-center gap-2 border-b border-ink-800 px-3 text-[12.5px]">
            <span className="font-medium text-ink-100">Preview · {preview.name}</span>
            <Badge tone={preview.total ? "green" : "red"}>{preview.total.toLocaleString("en-US")} valid rows</Badge>
            {preview.errors.length > 0 && <Badge tone="amber">{preview.errors.length >= 50 ? "50+" : preview.errors.length} malformed</Badge>}
          </div>
          <table className="w-full text-[12.5px]">
            <thead className="bg-ink-750 text-[11.5px] text-ink-400">
              <tr className="h-8">
                <th className="px-3 text-left font-medium">TN VED code</th>
                <th className="px-2 text-right font-medium">Duty</th>
                <th className="px-2 text-right font-medium">Specific</th>
                <th className="px-2 text-right font-medium">Excise</th>
                <th className="px-2 text-right font-medium">Export duty</th>
                <th className="px-3 text-left font-medium">Note</th>
              </tr>
            </thead>
            <tbody className="font-mono text-[12px] tnum">
              {preview.sample.map((r) => (
                <Row key={r.code} r={r} />
              ))}
            </tbody>
          </table>
          {preview.errors.length > 0 && (
            <div className="max-h-28 overflow-y-auto border-t border-ink-800 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-800">
              {preview.errors.map((e, i) => (
                <div key={i} className="flex gap-1.5">
                  <AlertTriangle size={11} className="mt-0.5 shrink-0" /> {e}
                </div>
              ))}
            </div>
          )}
          <div className="flex h-12 items-center justify-end gap-2 border-t border-ink-800 px-3">
            <span className="mr-auto text-[11.5px] text-ink-400">Replaces the whole table{info?.count ? ` (${info.count.toLocaleString("en-US")} codes now)` : ""}. Open cases use it on their next recalculation.</span>
            <Button variant="ghost" onClick={() => setPreview(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!preview.total || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api().commitTariff();
                  setMsg({ text: r.message, ok: true });
                  setPreview(null);
                  refresh();
                  onChanged?.();
                } catch (e) {
                  setMsg({ text: errorText(e), ok: false });
                }
                setBusy(false);
              }}
            >
              Confirm &amp; replace tariff table
            </Button>
          </div>
        </div>
      )}
      {msg && (
        <div className={cx("flex items-center gap-1.5 text-[12px]", msg.ok ? "text-emerald-700" : "text-rose-700")}>
          {msg.ok ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />} {msg.text}
        </div>
      )}
    </div>
  );
}

function Row({ r }: { r: TariffEntry }) {
  return (
    <tr className="h-8 border-t border-ink-800">
      <td className="px-3 text-ink-100">{r.code}</td>
      <td className="px-2 text-right text-ink-200">{fmtPct(r.duty_pct)}</td>
      <td className="px-2 text-right text-ink-300">{r.specific ? `${r.specific.amount} ${r.specific.currency}/${r.specific.per}` : "—"}</td>
      <td className="px-2 text-right text-ink-200">{fmtPct(r.excise_pct)}</td>
      <td className="px-2 text-right text-ink-200">{fmtPct(r.export_duty_pct)}</td>
      <td className="max-w-64 truncate px-3 font-sans text-[12px] text-ink-400">{r.note || ""}</td>
    </tr>
  );
}

export function TariffPage({ initialQ, onChanged }: { initialQ?: string; onChanged: () => void }) {
  const [q, setQ] = useState(initialQ ?? "");
  const [res, setRes] = useState<{ total: number; rows: TariffEntry[] } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => setQ(initialQ ?? ""), [initialQ]);
  useEffect(() => {
    const t = window.setTimeout(() => api().searchTariff(q).then(setRes), 150);
    return () => window.clearTimeout(t);
  }, [q, tick]);
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <PageHeader crumbs={["Tariff library"]} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[980px] space-y-5 px-6 py-5">
          <div>
            <h2 className="text-[15px] font-semibold">TN VED tariff table</h2>
            <p className="mt-0.5 text-[12.5px] text-ink-400">Rates here are used before any AI estimate and shown as verified. Matching uses the longest code prefix, so a 4-digit heading row covers every code under it.</p>
          </div>
          <TariffImport
            onChanged={() => {
              setTick((x) => x + 1);
              onChanged();
            }}
          />
          <div>
            <div className="mb-2 flex h-8 items-center gap-2">
              <div className="relative w-80">
                <Search size={14} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-400" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code prefix or note text" className={cx(inputCls, "pl-8 font-mono")} />
              </div>
              <span className="ml-auto text-[12px] text-ink-400 tnum">{res ? `${res.total.toLocaleString("en-US")} rows${res.total > res.rows.length ? `, showing ${res.rows.length}` : ""}` : ""}</span>
            </div>
            <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
              <table className="w-full text-[12.5px]">
                <thead className="sticky top-0 bg-ink-750 text-[11.5px] text-ink-400">
                  <tr className="h-8">
                    <th className="px-3 text-left font-medium">TN VED code</th>
                    <th className="px-2 text-right font-medium">Duty</th>
                    <th className="px-2 text-right font-medium">Specific</th>
                    <th className="px-2 text-right font-medium">Excise</th>
                    <th className="px-2 text-right font-medium">Export duty</th>
                    <th className="px-3 text-left font-medium">Note</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-[12px] tnum">
                  {res?.rows.map((r) => <Row key={r.code} r={r} />)}
                  {res && res.rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center font-sans text-[12.5px] text-ink-400">
                        {res.total === 0 && !q ? "The table is empty. Import your official tariff CSV above." : "No codes match."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
