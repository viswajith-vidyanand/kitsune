/**
 * Throughput probe + ETA primitives (ui-spec Â§6 / blueprint Step 9 data).
 *
 * Measures the machine's REAL tok/s with the configured model and context:
 *   - tokPerSec: decode speed = completion tokens / (stream end âˆ’ first delta)
 *   - ttftMs:    time to first streamed content delta (SSE)
 * Results are cached per (model, context) so the ETA screen re-renders instantly.
 *
 * NOTE (measured, this machine): research estimated 25â€“32 tok/s for an 8B Q4 on a
 * 6 GB laptop GPU; the actual RTX 3060 Laptop decodes at ~2.4 tok/s sustained
 * because it is thermally throttled to 900 MHz (88Â°C, SW thermal slowdown).
 * The app must MEASURE, never promise â€” this file is that honesty, in code.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { EngineConfig } from "../config.js";
import { ENGINE_HOME } from "../paths.js";

export interface ProbeResult {
  model: string;
  contextLen: number;
  tokPerSec: number;
  ttftMs: number | null;
  measuredAt: string;
}

const PROBE_PROMPT = [
  "Write exactly 192 tokens: a detailed, technically precise explanation of how a",
  "transistor amplifier's small-signal model maps to its DC bias point. Do not stop early."
].join(" ");

const PROBE_TOKENS = 192;
const CACHE = ENGINE_HOME;

async function readCache(key: string): Promise<ProbeResult | null> {
  try {
    const raw = await readFile(path.join(CACHE, "probe.json"), "utf8");
    const all = JSON.parse(raw) as Record<string, ProbeResult>;
    return all[key] ?? null;
  } catch {
    return null;
  }
}

export async function writeCache(result: ProbeResult): Promise<void> {
  await mkdir(CACHE, { recursive: true });
  const file = path.join(CACHE, "probe.json");
  let all: Record<string, ProbeResult> = {};
  try {
    all = JSON.parse(await readFile(file, "utf8")) as Record<string, ProbeResult>;
  } catch {
    /* first write */
  }
  all[`${result.model}@${result.contextLen}`] = result;
  await writeFile(file, JSON.stringify(all, null, 2), "utf8");
}

/** Run the probe against the live server (local llama-server, Ollama, or API-key provider). */
export async function measureThroughput(cfg: EngineConfig): Promise<ProbeResult> {
  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(`${cfg.modelBaseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {})
      },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: cfg.modelName,
        messages: [
          { role: "system", content: "You are a measurement instrument. Obey the token count." },
          { role: "user", content: PROBE_PROMPT }
        ],
        temperature: 0,
        max_tokens: PROBE_TOKENS,
        stream: true,
        stream_options: { include_usage: true }
      })
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Cannot reach model server at ${cfg.modelBaseUrl} (${msg}). Start/download a local model or enter an API key.`
    );
  }
  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => "");
    if (res.status === 503) {
      throw new Error("Local model server is still loading weights into memory — wait a few seconds and retry.");
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Authentication failed (HTTP ${res.status}) — check your API key.`);
    }
    throw new Error(`probe: model server HTTP ${res.status}${body ? ` (${body.slice(0, 140)})` : ""}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let ttftMs: number | null = null;
  let firstDeltaMs: number | null = null;
  let endMs: number | null = null;
  let completionTokens = 0;
  let chunkDeltas = 0;
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const payload = line.slice(6).trim();
      if (payload === "[DONE]") {
        endMs = Date.now();
        continue;
      }
      try {
        const chunk = JSON.parse(payload) as {
          choices?: { delta?: { content?: string; reasoning_content?: string } }[];
          usage?: { completion_tokens?: number };
        };
        const delta = chunk.choices?.[0]?.delta;
        // Qwen3 streams its "thinking" as reasoning_content; either counts as first token.
        if (delta?.content || delta?.reasoning_content) {
          const now = Date.now();
          ttftMs ??= now - started;
          firstDeltaMs ??= now;
          chunkDeltas += 1;
        }
        if (chunk.usage?.completion_tokens) completionTokens = chunk.usage.completion_tokens;
      } catch {
        /* keepalive/partial line */
      }
    }
  }
  endMs ??= Date.now();
  const effectiveTokens = completionTokens || chunkDeltas;
  const decodeSeconds = firstDeltaMs ? (endMs - firstDeltaMs) / 1000 : 0;
  // decode speed excludes prefill; fall back to total-time average if no deltas seen
  const tokPerSec = effectiveTokens
    ? decodeSeconds > 0
      ? effectiveTokens / decodeSeconds
      : effectiveTokens / ((endMs - started) / 1000)
    : 0;
  const result: ProbeResult = {
    model: cfg.modelName,
    contextLen: cfg.contextLen,
    tokPerSec: Math.round(tokPerSec * 10) / 10,
    ttftMs,
    measuredAt: new Date().toISOString()
  };
  await writeCache(result);
  return result;
}

export async function cachedProbe(cfg: EngineConfig): Promise<ProbeResult | null> {
  return readCache(`${cfg.modelName}@${cfg.contextLen}`);
}

/** Rough token estimate for a lesson: scenes Ã— avg tokens/scene (Step 9 real ETA uses probe). */
export const TOKENS_PER_SCENE = 2500;

export function estimateLessonEtaSeconds(opts: { scenes: number; tokPerSec: number }): number {
  if (opts.tokPerSec <= 0) return 0;
  return Math.round((opts.scenes * TOKENS_PER_SCENE) / opts.tokPerSec);
}

export function formatEta(seconds: number): string {
  if (seconds <= 0) return "unknown";
  const m = Math.floor(seconds / 60);
  if (m < 1) return "<1 min";
  if (m < 60) return `\u2248 ${m} min`;
  const h = Math.floor(m / 60);
  return `\u2248 ${h} h ${m % 60} min`;
}