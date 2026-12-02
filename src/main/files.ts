// Turns attached files into Claude content blocks.
// PDF and images go natively (Claude reads scans); spreadsheets and Word files
// are converted to text locally first.

import fs from "node:fs/promises";
import path from "node:path";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import type { AttachedFile } from "../shared/types";
import type { ContentBlock } from "./agents/claude";

const IMAGE_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export function detectKind(name: string): { kind: AttachedFile["kind"]; mime: string } {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".pdf") return { kind: "pdf", mime: "application/pdf" };
  if (IMAGE_MIME[ext]) return { kind: "image", mime: IMAGE_MIME[ext] };
  if ([".xlsx", ".xls", ".csv", ".ods"].includes(ext)) return { kind: "spreadsheet", mime: "application/vnd.ms-excel" };
  if (ext === ".docx") return { kind: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
  if ([".txt", ".md", ".xml", ".json"].includes(ext)) return { kind: "text", mime: "text/plain" };
  return { kind: "unsupported", mime: "application/octet-stream" };
}

export async function fileToBlocks(f: AttachedFile): Promise<ContentBlock[]> {
  const buf = await fs.readFile(f.path);
  const title = f.name;
  switch (f.kind) {
    case "pdf":
      return [
        {
          type: "document",
          title,
          source: { type: "base64", media_type: "application/pdf", data: buf.toString("base64") },
        },
      ];
    case "image":
      return [
        { type: "text", text: `Image file: ${title}` },
        {
          type: "image",
          source: { type: "base64", media_type: f.mime as "image/png", data: buf.toString("base64") },
        },
      ];
    case "spreadsheet": {
      const wb = XLSX.read(buf, { type: "buffer" });
      const text = wb.SheetNames.map((n) => `### Sheet: ${n}\n${XLSX.utils.sheet_to_csv(wb.Sheets[n])}`).join("\n\n");
      return [textDoc(title, text)];
    }
    case "docx": {
      const { value } = await mammoth.extractRawText({ buffer: buf });
      return [textDoc(title, value)];
    }
    case "text":
      return [textDoc(title, buf.toString("utf8"))];
    default:
      return [{ type: "text", text: `(${title}: unsupported file type, not read)` }];
  }
}

function textDoc(title: string, data: string): ContentBlock {
  return {
    type: "document",
    title,
    source: { type: "text", media_type: "text/plain", data: data || "(empty)" },
  };
}

/** Content for the in-app source viewer. PDFs and images go as bytes; the rest as text. */
export async function filePreview(f: AttachedFile): Promise<{ kind: AttachedFile["kind"]; mime: string; data?: Uint8Array; text?: string }> {
  const buf = await fs.readFile(f.path);
  if (f.kind === "pdf" || f.kind === "image") return { kind: f.kind, mime: f.mime, data: new Uint8Array(buf) };
  if (f.kind === "spreadsheet") {
    const wb = XLSX.read(buf, { type: "buffer" });
    return { kind: f.kind, mime: f.mime, text: wb.SheetNames.map((n) => `### ${n}\n${XLSX.utils.sheet_to_csv(wb.Sheets[n])}`).join("\n\n") };
  }
  if (f.kind === "docx") return { kind: f.kind, mime: f.mime, text: (await mammoth.extractRawText({ buffer: buf })).value };
  if (f.kind === "text") return { kind: f.kind, mime: f.mime, text: buf.toString("utf8") };
  return { kind: f.kind, mime: f.mime };
}
