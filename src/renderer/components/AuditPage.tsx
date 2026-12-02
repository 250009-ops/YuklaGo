import { useMemo } from "react";
import type { Case } from "../../shared/types";
import { duration } from "../lib/api";
import { caseRef } from "../lib/model";
import { PageHeader } from "./Shell";
import { Badge, RegimeBadge } from "./ui";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export function AuditPage({ cases, onOpen }: { cases: Case[]; onOpen: (id: string) => void }) {
  const exportsList = useMemo(() => cases.flatMap((c) => (c.exports ?? []).map((e) => ({ c, e }))).sort((a, b) => b.e.at.localeCompare(a.e.at)), [cases]);
  const runs = useMemo(() => cases.flatMap((c) => c.runs.map((r) => ({ c, r }))).sort((a, b) => b.r.started_at.localeCompare(a.r.started_at)).slice(0, 200), [cases]);
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <PageHeader crumbs={["Audit / exports"]} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1080px] space-y-6 px-6 py-5">
          <section>
            <h2 className="mb-2 text-[14px] font-semibold">Exported files</h2>
            <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
              <table className="w-full table-fixed text-[12.5px]">
                <thead className="bg-ink-750 text-[11.5px] text-ink-400">
                  <tr className="h-8 text-left">
                    <th className="w-36 px-3 font-medium">When</th>
                    <th className="w-[28%] px-2 font-medium">Case</th>
                    <th className="w-20 px-2 font-medium">Regime</th>
                    <th className="w-16 px-2 font-medium">Format</th>
                    <th className="px-3 font-medium">Saved to</th>
                  </tr>
                </thead>
                <tbody>
                  {exportsList.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-ink-400">
                        Nothing exported yet. Exports of XML, PDF and JSON are logged here.
                      </td>
                    </tr>
                  )}
                  {exportsList.map(({ c, e }, i) => (
                    <tr key={i} onClick={() => onOpen(c.id)} className="h-10 cursor-pointer border-t border-ink-800 hover:bg-ink-850">
                      <td className="px-3 font-mono text-[12px] text-ink-300 tnum">{when(e.at)}</td>
                      <td className="truncate px-2 text-ink-100">{c.title}</td>
                      <td className="px-2">
                        <RegimeBadge regime={c.regime} />
                      </td>
                      <td className="px-2 font-mono text-[12px] text-ink-200 uppercase">{e.kind}</td>
                      <td className="truncate px-3 font-mono text-[11.5px] text-ink-400" title={e.path}>
                        {e.path}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h2 className="mb-2 text-[14px] font-semibold">Agent runs</h2>
            <div className="overflow-hidden rounded-lg border border-ink-800 bg-ink-900">
              <table className="w-full table-fixed text-[12.5px]">
                <thead className="bg-ink-750 text-[11.5px] text-ink-400">
                  <tr className="h-8 text-left">
                    <th className="w-36 px-3 font-medium">Started</th>
                    <th className="px-2 font-medium">Case</th>
                    <th className="w-36 px-2 font-medium">Reference</th>
                    <th className="w-24 px-2 font-medium">Status</th>
                    <th className="w-20 px-2 text-right font-medium">Steps</th>
                    <th className="w-24 px-3 text-right font-medium">Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-ink-400">
                        No agent runs yet.
                      </td>
                    </tr>
                  )}
                  {runs.map(({ c, r }) => (
                    <tr key={r.id} onClick={() => onOpen(c.id)} className="h-10 cursor-pointer border-t border-ink-800 hover:bg-ink-850">
                      <td className="px-3 font-mono text-[12px] text-ink-300 tnum">{when(r.started_at)}</td>
                      <td className="truncate px-2 text-ink-100">{c.title}</td>
                      <td className="px-2 font-mono text-[11.5px] text-ink-400">{caseRef(c)}</td>
                      <td className="px-2">
                        <Badge tone={r.status === "done" ? "green" : r.status === "running" ? "blue" : r.status === "error" ? "red" : "neutral"}>{r.status}</Badge>
                      </td>
                      <td className="px-2 text-right font-mono text-[12px] text-ink-300 tnum">
                        {r.steps.filter((s) => s.status === "done").length}/{r.steps.length}
                      </td>
                      <td className="px-3 text-right font-mono text-[12px] text-ink-300 tnum">{duration(r.started_at, r.finished_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
