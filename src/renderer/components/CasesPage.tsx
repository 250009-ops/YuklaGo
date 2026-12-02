import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, FileCode2, FilePenLine, Plus, Search, X } from "lucide-react";
import type { Case, Client, Settings } from "../../shared/types";
import { fmt, timeAgo } from "../lib/api";
import { STATUS, caseRef, counts, customsValue } from "../lib/model";
import { Logo, PageHeader } from "./Shell";
import { Badge, Button, RegimeBadge, Segmented, Stat, cx, inputCls } from "./ui";

type Filter = "all" | "IM40" | "EX10" | "KTD";

export function CasesPage({
  cases,
  clients,
  settings,
  tariffCount,
  onOpen,
  onNew,
  onCorrection,
  onExport,
  onImportTariff,
}: {
  cases: Case[];
  clients: Client[];
  settings: Settings | null;
  tariffCount: number | null;
  onOpen: (id: string) => void;
  onNew: () => void;
  onCorrection: (id: string) => void;
  onExport: (id: string) => void;
  onImportTariff: () => void;
}) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [status, setStatus] = useState<"" | Case["status"]>("");
  const [hideBanner, setHideBanner] = useState(false);
  const clientName = (id: string | null) => clients.find((c) => c.id === id)?.name;

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return cases
      .filter((c) => filter === "all" || c.regime === filter)
      .filter((c) => !status || c.status === status)
      .filter((c) => {
        if (!s) return true;
        const hay = [c.title, caseRef(c), clientName(c.client_id), c.shipment?.contract.idn, c.shipment?.buyer.name, c.shipment?.seller.name, c.overrides.original_gtd_number, c.declaration?.boxes["7"]]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(s);
      })
      .map((c) => ({ c, k: counts(c), cv: customsValue(c) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cases, q, filter, status, clients]);

  const all = useMemo(() => cases.map((c) => counts(c)), [cases]);
  const activeDrafts = cases.filter((c) => c.status !== "ready").length;
  const unverified = all.reduce((a, k) => a + k.ai, 0);
  const pendingKtd = cases.filter((c) => c.regime === "KTD" && c.status !== "ready").length;

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <PageHeader crumbs={["Cases"]}>
        <Button variant="primary" onClick={onNew}>
          <Plus size={14} /> New case
        </Button>
      </PageHeader>
      {tariffCount === 0 && !hideBanner && (
        <div className="flex h-9 shrink-0 items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 text-[12.5px] text-amber-800">
          <AlertTriangle size={14} />
          TN VED tariff CSV not imported. Duty rates are currently AI estimates.
          <button onClick={onImportTariff} className="ml-1 inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline">
            Import CSV <ArrowRight size={12} />
          </button>
          <button onClick={() => setHideBanner(true)} className="ml-auto rounded p-1 hover:bg-amber-100" aria-label="Dismiss">
            <X size={13} />
          </button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="px-5 pt-4">
          <div className="grid grid-cols-4 divide-x divide-ink-800 rounded-lg border border-ink-800 bg-ink-900">
            <Stat label="Active drafts" value={activeDrafts} />
            <Stat label="Unverified AI fields" value={unverified} tone={unverified ? "amber" : "muted"} />
            <Stat label="Pending KTDs" value={pendingKtd} tone={pendingKtd ? "amber" : "muted"} />
            <Stat label="Current BRV" value={`${fmt(settings?.brv_uzs ?? null, 0)} UZS`} sub="УП-115 · from 01.09.2026" />
          </div>
          <div className="mt-4 flex h-10 items-center gap-2">
            <div className="relative w-80">
              <Search size={14} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search case, contract IDN, importer, GTD No." className={cx(inputCls, "pl-8")} />
            </div>
            <Segmented<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { id: "all", label: "All" },
                { id: "IM40", label: "IM-40" },
                { id: "EX10", label: "EX-10" },
                { id: "KTD", label: "KTD" },
              ]}
            />
            <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={cx(inputCls, "!w-40")}>
              <option value="">Any status</option>
              {Object.entries(STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
            <span className="ml-auto text-[12px] whitespace-nowrap text-ink-400">
              {rows.length} of {cases.length}
            </span>
          </div>
        </div>
        <div className="px-5 pt-2 pb-6">
          <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
            <table className="w-full table-fixed border-collapse text-[13px]">
              <thead className="sticky top-0 z-10 bg-ink-750 text-[11.5px] text-ink-400">
                <tr className="h-8 border-b border-ink-800 text-left">
                  <th className="w-[26%] px-3 font-medium">Case / reference</th>
                  <th className="w-24 px-3 font-medium">Regime</th>
                  <th className="px-3 font-medium">Counterparty / importer</th>
                  <th className="w-40 px-3 text-right font-medium">Customs value, UZS</th>
                  <th className="w-52 px-3 font-medium">Verification</th>
                  <th className="w-24 px-3 font-medium">Updated</th>
                  <th className="w-28 px-3" />
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-12 text-center text-[12.5px] text-ink-400">
                      {cases.length ? (
                        "No cases match these filters."
                      ) : (
                        <div className="flex flex-col items-center gap-3">
                          <Logo size={44} className="opacity-90" />
                          <div className="text-[14px] font-medium text-ink-100">No cases yet</div>
                          <div>Drop a shipment's documents into a new case and the agents draft the declaration.</div>
                          <Button variant="primary" onClick={onNew}>
                            <Plus size={14} /> New case
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
                {rows.map(({ c, k, cv }) => {
                  const st = STATUS[c.status];
                  const party = clientName(c.client_id) ?? (c.base_regime === "EX10" ? c.shipment?.buyer.name : c.shipment?.buyer.name) ?? "—";
                  return (
                    <tr key={c.id} onClick={() => onOpen(c.id)} className="group h-11 cursor-pointer border-b border-ink-800 last:border-0 hover:bg-ink-850">
                      <td className="px-3">
                        <div className="truncate font-medium text-ink-100">{c.title}</div>
                        <div className="font-mono text-[11px] text-ink-400">{c.regime === "KTD" && c.overrides.original_gtd_number ? `KTD of ${c.overrides.original_gtd_number}` : caseRef(c)}</div>
                      </td>
                      <td className="px-3">
                        <RegimeBadge regime={c.regime} />
                      </td>
                      <td className="truncate px-3 text-ink-200">{party}</td>
                      <td className="px-3 text-right font-mono text-[12.5px] text-ink-100 tnum">{cv == null ? <span className="text-ink-500">—</span> : fmt(cv, 0)}</td>
                      <td className="px-3">
                        {c.declaration ? (
                          <div className="flex items-center gap-1.5 text-[12px]">
                            <span className={cx("size-1.5 rounded-full", k.errors ? "bg-rose-500" : k.ai ? "bg-amber-400" : "bg-emerald-500")} />
                            <span className="text-ink-200 tnum">
                              {k.verified}/{k.total} verified
                            </span>
                            {k.critical > 0 && <span className="text-amber-700 tnum">· {k.critical} critical</span>}
                            {k.errors > 0 && <span className="text-rose-700 tnum">· {k.errors} err</span>}
                          </div>
                        ) : (
                          <Badge tone={st.tone}>{st.label}</Badge>
                        )}
                      </td>
                      <td className="px-3 text-[12px] text-ink-400">{timeAgo(c.updated_at)}</td>
                      <td className="px-2">
                        <div className="flex justify-end gap-0.5 opacity-0 group-hover:opacity-100">
                          {c.regime !== "KTD" && c.declaration && c.filed_at && (
                            <IconBtn title="Correct (KTD)" onClick={() => onCorrection(c.id)}>
                              <FilePenLine size={14} />
                            </IconBtn>
                          )}
                          {c.xml && (
                            <IconBtn title="Export XML" onClick={() => onExport(c.id)}>
                              <FileCode2 size={14} />
                            </IconBtn>
                          )}
                          <IconBtn title="Open" onClick={() => onOpen(c.id)}>
                            <ArrowRight size={14} />
                          </IconBtn>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="flex size-7 items-center justify-center rounded-md text-ink-400 hover:bg-ink-750 hover:text-ink-100"
    >
      {children}
    </button>
  );
}
