/**
 * OpenAI-compatible client for the local llama-server.
 *
 * Two failure modes dominate on small local models (research §2, blueprint D5):
 *   1. malformed JSON (fences, prose, bare values) → parseJsonResponse repairs;
 *   2. a second failure → exactly one corrective retry with the parse error appended,
 *      then fail loudly with a capped raw snippet so jobs get `scene:{i}:{stage}` errors.
 */
import { parseJsonResponse } from "@openmaic/generation/browser";
import type { EngineConfig } from "../config.js";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface ChatOptions {
  messages: ChatMessage[];
  responseFormat?: "json_object" | "text";
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}

export interface ChatResult {
  content: string;
  usage?: { promptTokens?: number; completionTokens?: number };
  raw: unknown;
}

export class ModelClientError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = "ModelClientError";
  }
}

/** One chat completion against the local server. */
export async function chatCompletion(
  opts: ChatOptions,
  cfg: EngineConfig,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<ChatResult> {
  const doFetch = fetchImpl;
  // A call with no timeout can never come back: if llama.cpp stalls mid-stream
  // without an RST, this await never settles, the module stays "preparing", the
  // job polls "running" forever, and the event loop is blocked. The configured
  // timeout used to be dead config — every OTHER network call in the engine has
  // one, but not the generation path. The fallback below only applies if a caller
  // constructs a config without one (tests); production uses config.ts's 10 min.
  const timeout = cfg.requestTimeoutMs && cfg.requestTimeoutMs > 0 ? cfg.requestTimeoutMs : 15 * 60_000;
  const signal = opts.signal ?? AbortSignal.timeout(timeout);
  const res = await doFetch(`${cfg.modelBaseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {})
    },
    signal,
    body: JSON.stringify({
      model: cfg.modelName,
      messages: opts.messages,
      temperature: opts.temperature ?? 0.2,
      ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
      ...(opts.responseFormat === "json_object" ? { response_format: { type: "json_object" } } : {})
    })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ModelClientError(`model server HTTP ${res.status}: ${body.slice(0, 300)}`);
  }
  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const content = json.choices?.[0]?.message?.content ?? "";
  if (!content) throw new ModelClientError("model server returned empty content");
  return {
    content,
    usage: { promptTokens: json.usage?.prompt_tokens, completionTokens: json.usage?.completion_tokens },
    raw: json
  };
}

/** Generate + parse JSON with repair and exactly one corrective retry. */
export async function generateJson<T = unknown>(
  opts: { system: string; user: string; maxAttempts?: 1 | 2; signal?: AbortSignal; fetchImpl?: FetchLike },
  cfg: EngineConfig
): Promise<{ value: T; attempts: number }> {
  const attempts = opts.maxAttempts ?? 2;
  const messages: ChatMessage[] = [
    { role: "system", content: opts.system },
    { role: "user", content: opts.user }
  ];
  let lastError = "";
  for (let i = 1; i <= attempts; i++) {
    const result = await chatCompletion(
      { messages, responseFormat: "json_object", signal: opts.signal },
      cfg,
      opts.fetchImpl
    );
    try {
      const parsed = parseJsonResponse<T>(result.content);
      // parseJsonResponse is a lenient repairer: unparseable text comes back as the raw
      // string (or null), and arrays are not the JSON *object* our schemas promise.
      const isObject = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
      if (!isObject) throw new Error("reply was not a JSON object");
      return { value: parsed, attempts: i };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (i < attempts) {
        // corrective retry: append the parse error, keep it short
        messages.push({ role: "assistant", content: result.content });
        messages.push({
          role: "user",
          content: `That was not parseable: ${lastError}. Reply again with ONLY the JSON object, no prose, no markdown fences.`
        });
      }
    }
  }
  const snippet = lastError.slice(0, 200);
  throw new ModelClientError(`model did not return valid JSON after ${attempts} attempt(s): ${snippet}`);
}