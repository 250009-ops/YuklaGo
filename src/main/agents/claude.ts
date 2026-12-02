// Thin agent loop over the Claude Messages API (streaming, adaptive thinking,
// client tools + optional server-side web search). Each pipeline agent ends by
// calling `submit_result`, whose input is validated with Zod before use.

import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import type { Settings, StepLogEntry } from "../../shared/types";
import { toInputSchema } from "./schemas";
import { PlanClient, runAgentPlan } from "./plan";

import type * as Beta from "@anthropic-ai/sdk/resources/beta/messages/messages";
export type ContentBlock = Beta.BetaContentBlockParam;

export interface ClientTool {
  name: string;
  description: string;
  schema: z.ZodType;
  /** Text, or content blocks (for example a screenshot) for the tool result. */
  run: (input: any) => Promise<string | ToolResultContent[]>;
}

export type ToolResultContent = Beta.BetaTextBlockParam | Beta.BetaImageBlockParam;

export interface AgentHooks {
  onThinking?: (text: string) => void;
  onText?: (text: string) => void;
  onLog?: (entry: Omit<StepLogEntry, "at">) => void;
  signal?: AbortSignal;
}

export interface RunAgentOptions<T> extends AgentHooks {
  client: Anthropic | PlanClient;
  settings: Settings;
  /** Overrides settings.model for this step (a faster model for simpler steps). */
  model?: string;
  system: string;
  messages: Beta.BetaMessageParam[];
  tools?: ClientTool[];
  submit?: { description: string; schema: z.ZodType<T> };
  webSearch?: boolean;
  maxTurns?: number;
  /** Upper bound for one plan-mode (CLI) call, in ms. */
  timeoutMs?: number;
}

export interface RunAgentResult<T> {
  result: T | null;
  text: string;
  messages: Beta.BetaMessageParam[];
}

export class AgentError extends Error {}

export async function runAgent<T>(opts: RunAgentOptions<T>): Promise<RunAgentResult<T>> {
  if (opts.client instanceof PlanClient) {
    const r = await runAgentPlan({ ...opts, client: opts.client });
    return { ...r, messages: opts.messages };
  }
  const { settings } = opts;
  const client = opts.client;
  const messages = [...opts.messages];
  const clientTools = [...(opts.tools ?? [])];
  const SUBMIT = "submit_result";

  const toolDefs: Beta.BetaToolUnion[] = clientTools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: toInputSchema(t.schema),
    eager_input_streaming: true,
  }));
  if (opts.submit) {
    toolDefs.push({
      name: SUBMIT,
      description: opts.submit.description,
      input_schema: toInputSchema(opts.submit.schema),
      eager_input_streaming: true,
    });
  }
  if (opts.webSearch) {
    toolDefs.push({ type: "web_search_20260209", name: "web_search", max_uses: 6 });
  }

  let finalText = "";
  let nudges = 0;
  for (let turn = 0; turn < (opts.maxTurns ?? 12); turn++) {
    if (opts.signal?.aborted) throw new AgentError("Cancelled");
    const stream = client.beta.messages.stream(
      {
        model: opts.model ?? settings.model,
        max_tokens: 64000,
        thinking: { type: "adaptive", display: "summarized" },
        output_config: { effort: settings.effort },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
        tools: toolDefs.length ? toolDefs : undefined,
        messages,
      },
      { signal: opts.signal },
    );

    stream.on("streamEvent", (event) => {
      if (event.type === "content_block_delta") {
        if (event.delta.type === "thinking_delta") opts.onThinking?.(event.delta.thinking);
        else if (event.delta.type === "text_delta") opts.onText?.(event.delta.text);
      }
    });

    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") {
      throw new AgentError(`The model declined this step${msg.stop_details?.category ? ` (${msg.stop_details.category})` : ""}.`);
    }
    if (msg.stop_reason === "max_tokens") throw new AgentError("The response was cut off (max_tokens).");

    messages.push({ role: "assistant", content: msg.content as Beta.BetaContentBlockParam[] });

    for (const block of msg.content) {
      if (block.type === "text") finalText += block.text;
      if (block.type === "server_tool_use" && block.name === "web_search") {
        opts.onLog?.({ kind: "search", text: `Web search: ${String((block.input as { query?: string }).query ?? "")}` });
      }
      if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
        const titles = block.content.slice(0, 3).map((r) => ("title" in r ? r.title : "")).filter(Boolean);
        if (titles.length) opts.onLog?.({ kind: "search", text: `Found: ${titles.join(" · ")}` });
      }
    }

    if (msg.stop_reason === "pause_turn") continue;

    const toolUses = msg.content.filter((b): b is Beta.BetaToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0) {
      if (!opts.submit) return { result: null, text: finalText, messages };
      if (nudges++ >= 2) throw new AgentError("The agent finished without submitting a result.");
      messages.push({ role: "user", content: `Call ${SUBMIT} now with your final result.` });
      continue;
    }

    const results: Beta.BetaToolResultBlockParam[] = [];
    let submitted: T | null = null;
    for (const tu of toolUses) {
      if (tu.name === SUBMIT && opts.submit) {
        const parsed = opts.submit.schema.safeParse(tu.input);
        if (parsed.success) {
          submitted = parsed.data;
          results.push({ type: "tool_result", tool_use_id: tu.id, content: "Accepted." });
        } else {
          opts.onLog?.({ kind: "warn", text: "Result did not match the schema; asking the agent to fix it." });
          results.push({
            type: "tool_result",
            tool_use_id: tu.id,
            is_error: true,
            content: `INVALID_INPUT: ${parsed.error.message.slice(0, 2000)}`,
          });
        }
        continue;
      }
      const tool = clientTools.find((t) => t.name === tu.name);
      if (!tool) {
        results.push({ type: "tool_result", tool_use_id: tu.id, is_error: true, content: `Unknown tool ${tu.name}` });
        continue;
      }
      const parsed = tool.schema.safeParse(tu.input);
      if (!parsed.success) {
        results.push({ type: "tool_result", tool_use_id: tu.id, is_error: true, content: `INVALID_INPUT: ${parsed.error.message.slice(0, 1500)}` });
        continue;
      }
      opts.onLog?.({ kind: "tool", text: `${tool.name}(${shortJson(parsed.data)})` });
      try {
        const out = await tool.run(parsed.data);
        results.push({ type: "tool_result", tool_use_id: tu.id, content: out });
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        opts.onLog?.({ kind: "warn", text: `${tool.name} failed: ${m}` });
        results.push({ type: "tool_result", tool_use_id: tu.id, is_error: true, content: m });
      }
    }
    messages.push({ role: "user", content: results });
    if (submitted !== null) return { result: submitted, text: finalText, messages };
  }
  throw new AgentError("The agent ran out of turns.");
}

function shortJson(v: unknown) {
  const s = JSON.stringify(v);
  return s.length > 140 ? s.slice(0, 137) + "…" : s;
}

export function describeApiError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "The Anthropic API key was rejected. Check it in Settings.";
  if (e instanceof Anthropic.PermissionDeniedError) return "This API key has no access to the selected model.";
  if (e instanceof Anthropic.RateLimitError) return "Rate limited by the Anthropic API. Wait a minute and retry.";
  if (e instanceof Anthropic.BadRequestError) return `The API rejected the request: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return "Could not reach api.anthropic.com. Check the internet connection.";
  if (e instanceof Anthropic.APIError) return `Anthropic API error ${e.status ?? ""}: ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}
