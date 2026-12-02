import { useEffect, useMemo, useState } from "react";
import { ExternalLink, FileText, Minus, Plus, Search } from "lucide-react";
import type { AttachedFile, Case, DocType } from "../../shared/types";
import { api } from "../lib/api";
import { docsForBox } from "../lib/model";
import { Empty, cx } from "./ui";

const DOC_LABEL: Record<DocType, string> = {
  invoice: "Invoice",
  contract: "Contract",
  specification: "Specification",
  packing_list: "Packing list",
  cmr: "CMR",
  bill_of_lading: "B/L",
  awb: "AWB",
  certificate_of_origin: "Origin cert.",
  certificate_of_conformity: "Conformity",
  other: "Other",
};

export interface SourceFocus {
  box: string;
  value: string;
  nonce: number;
}

type Loaded = { kind: AttachedFile["kind"]; url?: string; text?: string } | null;

export function SourceViewer({ c, focus }: { c: Case; focus: SourceFocus | null }) {
  const docType = (f: AttachedFile): DocType | null => c.shipment?.documents.find((d) => d.file_name === f.name)?.doc_type ?? null;
  const [fileId, setFileId] = useState<string | null>(c.files[0]?.id ?? null);
  const [loaded, setLoaded] = useState<Loaded>(null);
  const [zoom, setZoom] = useState(1);
  const [q, setQ] = useState("");

  // Field clicked in the form: open the document that backs that box and search for the value.
  useEffect(() => {
    if (!focus) return;
    const want = docsForBox(focus.box);
    const hit = want.map((t) => c.files.find((f) => docType(f) === t)).find(Boolean);
    if (hit) setFileId(hit.id);
    setQ(searchTerm(focus.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);

  useEffect(() => {
    if (!c.files.some((f) => f.id === fileId)) setFileId(c.files[0]?.id ?? null);
  }, [c.files, fileId]);

  useEffect(() => {
    let url: string | undefined;
    let alive = true;
    setLoaded(null);
    if (!fileId) return;
    api()
      .readFile(c.id, fileId)
      .then((r) => {
        if (!alive || !r) return;
        if (r.data) {
          url = URL.createObjectURL(new Blob([r.data as BlobPart], { type: r.mime }));
          setLoaded({ kind: r.kind, url });
        } else setLoaded({ kind: r.kind, text: r.text });
      })
      .catch(() => alive && setLoaded({ kind: "unsupported" }));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [c.id, fileId]);

  const file = c.files.find((f) => f.id === fileId) ?? null;

  if (c.files.length === 0)
    return (
      <Empty icon={<FileText size={26} />} title="No documents">
        Attach the shipment documents to see them here next to the form.
      </Empty>
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-end gap-0.5 overflow-x-auto border-b border-ink-800 px-2">
        {c.files.map((f) => {
          const t = docType(f);
          return (
            <button
              key={f.id}
              onClick={() => setFileId(f.id)}
              title={f.name}
              className={cx(
                "relative flex h-8 max-w-40 shrink-0 items-center gap-1.5 rounded-t-md px-2.5 text-[12px]",
                f.id === fileId ? "border border-b-0 border-ink-800 bg-ink-900 text-ink-100" : "text-ink-400 hover:text-ink-200",
              )}
            >
              <span className="truncate">{t ? DOC_LABEL[t] : f.name}</span>
            </button>
          );
        })}
      </div>
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-ink-800 bg-ink-900 px-3">
        <span className="min-w-0 truncate text-[12px] text-ink-300">{file?.name}</span>
        <div className="ml-auto flex items-center gap-1">
          {loaded?.kind !== "pdf" && (
            <div className="relative">
              <Search size={12} className="absolute top-1/2 left-2 -translate-y-1/2 text-ink-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find in document" className="h-7 w-40 rounded-md border border-ink-800 bg-ink-900 pr-2 pl-6 text-[12px] outline-none focus:border-brand-500" />
            </div>
          )}
          {loaded?.kind === "image" && (
            <>
              <IconBtn label="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))}>
                <Minus size={13} />
              </IconBtn>
              <span className="w-10 text-center font-mono text-[11px] text-ink-400">{Math.round(zoom * 100)}%</span>
              <IconBtn label="Zoom in" onClick={() => setZoom((z) => Math.min(4, z + 0.25))}>
                <Plus size={13} />
              </IconBtn>
            </>
          )}
          {file && (
            <IconBtn label="Open in default app" onClick={() => api().openFile(c.id, file.id)}>
              <ExternalLink size={13} />
            </IconBtn>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-ink-750">
        {!loaded && <div className="p-4 text-[12px] text-ink-400">Loading…</div>}
        {loaded?.kind === "pdf" && loaded.url && <iframe title="PDF" src={`${loaded.url}#toolbar=1&navpanes=0`} className="h-full w-full border-0 bg-white" />}
        {loaded?.kind === "image" && loaded.url && (
          <div className="p-3">
            <img src={loaded.url} alt={file?.name} style={{ width: `${zoom * 100}%` }} className="mx-auto block max-w-none rounded border border-ink-800 bg-white shadow-sm" />
          </div>
        )}
        {loaded?.text != null && <TextDoc text={loaded.text} q={q} />}
        {loaded?.kind === "unsupported" && <div className="p-4 text-[12px] text-ink-400">This file type can't be previewed. Use "Open in default app".</div>}
      </div>
      {focus && loaded?.kind === "pdf" && q && (
        <div className="shrink-0 border-t border-ink-800 bg-amber-50 px-3 py-1.5 text-[11.5px] text-amber-800">
          Looking for <b className="font-mono">{q}</b>. Press Ctrl+F in the PDF to find it.
        </div>
      )}
    </div>
  );
}

function TextDoc({ text, q }: { text: string; q: string }) {
  const parts = useMemo(() => {
    const words = q.trim().split(/\s+/).filter(Boolean);
    // Try the full value first, then shorter word prefixes, so "X LLC" still finds "X" in the document.
    for (let n = words.length; n >= 1; n--) {
      const t = words.slice(0, n).join(" ");
      if (t.length < 2) break;
      const rx = new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")})`, "gi");
      const split = text.split(rx);
      if (split.length > 1) return split;
    }
    return [text];
  }, [text, q]);
  useEffect(() => {
    document.querySelector("#src-doc mark")?.scrollIntoView({ block: "center" });
  }, [parts]);
  return (
    <pre id="src-doc" className="m-3 rounded-md border border-ink-800 bg-white p-4 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink-200 shadow-sm">
      {parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : p))}
    </pre>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button title={label} aria-label={label} onClick={onClick} className="flex size-7 items-center justify-center rounded-md text-ink-400 hover:bg-ink-750 hover:text-ink-100">
      {children}
    </button>
  );
}

/** Pick a searchable token from a field value: the first long word or number. */
function searchTerm(v: string): string {
  const s = (v || "").trim();
  if (!s) return "";
  const num = s.match(/\d[\d\s.,]{3,}/);
  if (num && /^\d/.test(s)) return num[0].trim().replace(/[.,]00$/, "");
  const word = s.split(/[,;·()]/)[0].trim();
  return word.length > 40 ? word.slice(0, 40) : word;
}
