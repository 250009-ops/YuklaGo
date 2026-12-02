// LOCAL TEST MODE: runs an agent step through the official Claude Code CLI signed in
// with the owner's own Claude plan (token from `claude setup-token`), instead of an API key.
// Only for the owner's own testing on their own computer. Real use stays on the API key.
//
// One CLI process per agent step: the documents go in as stream-json content blocks,
// `--json-schema` returns the submit_result object, and partial messages stream the
// model's thinking and text to the UI while it works. Client tools (case edits, the
// ED1 browser tools) are served to the CLI from a private MCP server on 127.0.0.1 that
// lives only for that one call.

import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { z } from "zod";
import type { Settings } from "../../shared/types";
import { toInputSchema } from "./schemas";
import type * as Beta from "@anthropic-ai/sdk/resources/beta/messages/messages";

export class PlanClient {
  readonly kind = "plan" as const;
  constructor(readonly token: string | null) {}
}

type ToolOut = string | (Beta.BetaTextBlockParam | Beta.BetaImageBlockParam)[];
type PlanTool = { name: string; description: string; schema: z.ZodType; run: (input: any) => Promise<ToolOut> };
type LogKind = "info" | "tool" | "result" | "warn" | "search";

export interface PlanRunOptions<T> {
  client: PlanClient;
  settings: Settings;
  model?: string;
  system: string;
  messages: Beta.BetaMessageParam[];
  tools?: PlanTool[];
  submit?: { description: string; schema: z.ZodType<T> };
  webSearch?: boolean;
  maxTurns?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onThinking?: (text: string) => void;
  onText?: (text: string) => void;
  onLog?: (entry: { kind: LogKind; text: string }) => void;
}

const CALL_TIMEOUT_MS = 6 * 60_000;
const MCP_NAME = "ylg";

/** Where the Claude Code CLI lives. Spawned directly (not via the .cmd shim) so arguments stay intact. */
export function claudeBinary(): string {
  const candidates = [
    process.env.CLAUDE_CODE_BIN,
    process.env.APPDATA && path.join(process.env.APPDATA, "npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"),
    path.join(os.homedir(), ".local", "bin", process.platform === "win32" ? "claude.exe" : "claude"),
  ].filter((p): p is string => !!p);
  return candidates.find((p) => fs.existsSync(p)) ?? (process.platform === "win32" ? "claude.exe" : "claude");
}

class PlanError extends Error {}

export async function runAgentPlan<T>(opts: PlanRunOptions<T>): Promise<{ result: T | null; text: string }> {
  const tools = opts.tools ?? [];
  let system = opts.system;
  if (opts.submit) system += `\n\nYour final answer is the structured result: ${opts.submit.description}`;
  const mcp = tools.length ? await startMcpServer(tools, opts) : null;
  try {
    const content = toCliContent(opts.messages);
    let lastError = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      const extra = lastError ? [{ type: "text", text: `Your previous result was rejected: ${lastError}. Fix it.` }] : [];
      const out = await callCli({ ...opts, system, content: [...content, ...extra], mcp });
      if (!opts.submit) return { result: null, text: out.text };
      const parsed = opts.submit.schema.safeParse(out.structured);
      if (parsed.success) return { result: parsed.data, text: out.text };
      lastError = parsed.error.message.slice(0, 1500);
      opts.onLog?.({ kind: "warn", text: "Result did not match the schema; asking the agent to fix it." });
    }
    throw new PlanError(`The agent's result did not match the expected format: ${lastError.slice(0, 300)}`);
  } finally {
    mcp?.close();
  }
}

/** Flattens the conversation into one user turn: earlier turns as text, the last turn's blocks as they are. */
function toCliContent(messages: Beta.BetaMessageParam[]): unknown[] {
  const last = messages[messages.length - 1];
  const earlier = messages.slice(0, -1);
  const blocks: unknown[] = [];
  if (earlier.length) {
    const transcript = earlier
      .map((m) => `${m.role === "user" ? "DECLARANT" : "YOU"}: ${typeof m.content === "string" ? m.content : (m.content ?? []).map((b) => ("text" in b ? b.text : "")).join("")}`)
      .join("\n\n");
    blocks.push({ type: "text", text: `Earlier conversation:\n${transcript}` });
  }
  if (last) {
    if (typeof last.content === "string") blocks.push({ type: "text", text: last.content });
    else blocks.push(...(last.content ?? []));
  }
  return blocks;
}

// ---------------------------------------------------------------------------
// A minimal MCP server (Streamable HTTP, JSON responses) for the app's own tools.
// Bound to 127.0.0.1 with a random bearer token; closed when the call ends.
// ---------------------------------------------------------------------------
interface McpHandle {
  url: string;
  token: string;
  close: () => void;
}

function startMcpServer(tools: PlanTool[], opts: PlanRunOptions<unknown>): Promise<McpHandle> {
  const token = randomBytes(24).toString("hex");
  const list = tools.map((t) => ({ name: t.name, description: t.description, inputSchema: toInputSchema(t.schema) }));
  const server = http.createServer((req, res) => {
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(401).end();
      return;
    }
    if (req.method !== "POST") {
      res.writeHead(405).end();
      return;
    }
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", async () => {
      let msg: any;
      try {
        msg = JSON.parse(body);
      } catch {
        res.writeHead(400).end();
        return;
      }
      const reply = (result: unknown) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result }));
      };
      if (msg.id === undefined || msg.id === null) {
        res.writeHead(202).end(); // a notification
        return;
      }
      switch (msg.method) {
        case "initialize":
          return reply({ protocolVersion: msg.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "yuklago", version: "1" } });
        case "ping":
          return reply({});
        case "tools/list":
          return reply({ tools: list });
        case "tools/call": {
          const tool = tools.find((t) => t.name === msg.params?.name);
          if (!tool) return reply({ isError: true, content: [{ type: "text", text: `Unknown tool ${msg.params?.name}` }] });
          const parsed = tool.schema.safeParse(msg.params?.arguments ?? {});
          if (!parsed.success) return reply({ isError: true, content: [{ type: "text", text: `INVALID_INPUT: ${parsed.error.message.slice(0, 1500)}` }] });
          opts.onLog?.({ kind: "tool", text: `${tool.name}(${shortJson(parsed.data)})` });
          try {
            return reply({ content: toMcpContent(await tool.run(parsed.data)) });
          } catch (e) {
            const m = e instanceof Error ? e.message : String(e);
            opts.onLog?.({ kind: "warn", text: `${tool.name} failed: ${m}` });
            return reply({ isError: true, content: [{ type: "text", text: m }] });
          }
        }
        default:
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: "Method not found" } }));
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as { port: number }).port;
      resolve({ url: `http://127.0.0.1:${port}/mcp`, token, close: () => server.close() });
    });
  });
}

function toMcpContent(out: ToolOut) {
  if (typeof out === "string") return [{ type: "text", text: out }];
  return out.map((b) =>
    b.type === "image" && b.source.type === "base64"
      ? { type: "image", data: b.source.data, mimeType: b.source.media_type }
      : { type: "text", text: b.type === "text" ? b.text : "" },
  );
}

function shortJson(v: unknown) {
  const s = JSON.stringify(v);
  return s.length > 140 ? s.slice(0, 137) + "…" : s;
}

function callCli(opts: PlanRunOptions<unknown> & { system: string; content: unknown[]; mcp: McpHandle | null }): Promise<{ text: string; structured: unknown }> {
  const model = opts.model ?? opts.settings.model;
  const builtins = opts.webSearch ? "WebSearch" : "";
  const args = [
    "-p",
    "--input-format", "stream-json",
    "--output-format", "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--model", model,
    "--effort", opts.settings.effort,
    "--max-turns", String(opts.maxTurns ?? (opts.mcp ? 40 : opts.webSearch ? 12 : 4)),
    "--tools", builtins,
    "--setting-sources", "",
    "--strict-mcp-config",
    "--no-session-persistence",
    "--system-prompt", opts.system,
  ];
  const allowed = [opts.webSearch ? "WebSearch" : "", opts.mcp ? `mcp__${MCP_NAME}` : ""].filter(Boolean);
  if (allowed.length) args.push("--allowedTools", ...allowed);
  if (opts.mcp) {
    args.push("--mcp-config", JSON.stringify({ mcpServers: { [MCP_NAME]: { type: "http", url: opts.mcp.url, headers: { Authorization: `Bearer ${opts.mcp.token}` } } } }));
  }
  if (opts.submit) args.push("--json-schema", JSON.stringify(toInputSchema(opts.submit.schema)));
  const timeoutMs = opts.timeoutMs ?? CALL_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const env: NodeJS.ProcessEnv = { ...process.env, ANTHROPIC_API_KEY: "" };
    if (opts.client.token) env.CLAUDE_CODE_OAUTH_TOKEN = opts.client.token;
    const bin = claudeBinary();
    // Run in an empty temp folder so the CLI loads no project files.
    const child = spawn(bin, args, { cwd: os.tmpdir(), env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let buf = "";
    let err = "";
    let text = "";
    let result: { is_error?: boolean; result?: string; structured_output?: unknown; subtype?: string } | null = null;
    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(() => {
      child.kill();
      done(() => reject(new PlanError(`The Claude plan call timed out after ${Math.round(timeoutMs / 60000)} minutes.`)));
    }, timeoutMs);
    opts.signal?.addEventListener("abort", () => {
      child.kill();
      done(() => reject(new PlanError("Cancelled")));
    });

    const handle = (line: string) => {
      let ev: any;
      try {
        ev = JSON.parse(line);
      } catch {
        return;
      }
      if (ev.type === "stream_event" && ev.event?.type === "content_block_delta") {
        const d = ev.event.delta;
        if (d?.type === "thinking_delta" && d.thinking) opts.onThinking?.(d.thinking);
        else if (d?.type === "text_delta" && d.text && !opts.submit) {
          text += d.text;
          opts.onText?.(d.text);
        }
      } else if (ev.type === "assistant" && Array.isArray(ev.message?.content)) {
        for (const b of ev.message.content) {
          if (b.type === "tool_use" && b.name === "WebSearch") opts.onLog?.({ kind: "search", text: `Web search: ${String(b.input?.query ?? "")}` });
        }
      } else if (ev.type === "result") {
        result = ev;
      }
    };
    child.stdout.on("data", (d: Buffer) => {
      buf += d.toString("utf8");
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        handle(buf.slice(0, i));
        buf = buf.slice(i + 1);
      }
    });
    child.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
    child.on("error", (e) =>
      done(() => reject(new PlanError(`Claude Code CLI not found (${bin}): ${e.message}. Install it with "npm i -g @anthropic-ai/claude-code".`))),
    );
    child.on("close", (code) => {
      if (buf.trim()) handle(buf);
      done(() => {
        const r = result as typeof result;
        if (!r) return reject(new PlanError(`Claude Code exited (${code}) without a result: ${(err || "no output").slice(0, 300)}`));
        if (r.is_error || r.subtype !== "success") {
          const msg = String(r.result ?? r.subtype ?? "unknown error");
          if (r.subtype === "error_max_turns") return reject(new PlanError("The agent used all its steps without finishing."));
          return reject(new PlanError(/log ?in/i.test(msg) ? "Claude plan is not signed in. Add the plan token in Settings, or run `claude setup-token`." : `Claude plan error: ${msg.slice(0, 300)}`));
        }
        if (!text && r.result && !opts.submit) {
          text = r.result;
          opts.onText?.(text);
        }
        resolve({ text, structured: r.structured_output ?? null });
      });
    });
    child.stdin.end(JSON.stringify({ type: "user", message: { role: "user", content: opts.content } }) + "\n");
  });
}
