/**
 * Step 2 unit tests â€” node:test, fake transport (no model server needed).
 * Covers: request shape, retry-on-malformed (repair + one corrective retry),
 * give-up after attempts, abort propagation, AICallFn delegation.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chatCompletion, generateJson, type FetchLike } from "../src/model/client.js";
import { createLocalAICall } from "../src/model/aicallfn.js";
import { estimateLessonEtaSeconds, formatEta } from "../src/model/probe.js";
import type { EngineConfig } from "../src/config.js";

const cfg: EngineConfig = {
  port: 8781,
  modelBaseUrl: "http://127.0.0.1:8080/v1",
  modelName: "test-model",
  contextLen: 16384,
  requestTimeoutMs: 5000
};

function okFetch(body: unknown, calls: { url?: string; init?: RequestInit }[] = []): FetchLike {
  return async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  };
}

test("chatCompletion posts the OpenAI-compatible body and parses content", async () => {
  const calls: { url?: string; init?: RequestInit }[] = [];
  const fetchImpl = okFetch(
    { choices: [{ message: { content: "hello" } }], usage: { prompt_tokens: 5, completion_tokens: 1 } },
    calls
  );
  const r = await chatCompletion({ messages: [{ role: "user", content: "hi" }] }, cfg, fetchImpl);
  assert.equal(r.content, "hello");
  assert.equal(calls[0].url, "http://127.0.0.1:8080/v1/chat/completions");
  const body = JSON.parse(String(calls[0].init?.body));
  assert.equal(body.model, "test-model");
  assert.deepEqual(body.messages, [{ role: "user", content: "hi" }]);
});

test("generateJson returns parsed value on valid reply and sends response_format", async () => {
  const calls: { url?: string; init?: RequestInit }[] = [];
  const fetchImpl = okFetch({ choices: [{ message: { content: '{"ok":1}' } }] }, calls);
  const { value, attempts } = await generateJson({ system: "s", user: "u", fetchImpl }, cfg);
  assert.deepEqual(value, { ok: 1 });
  assert.equal(attempts, 1);
  assert.equal(JSON.parse(String(calls[0].init?.body)).response_format.type, "json_object");
});

test("generateJson retries once on malformed reply, succeeds on attempt 2", async () => {
  let n = 0;
  const fetchImpl: FetchLike = async () => {
    n += 1;
    const content = n === 1 ? "I'm afraid I can't do that, Dave." : '```json\n{"ok":2}\n```';
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  };
  const { value, attempts } = await generateJson({ system: "s", user: "u", fetchImpl }, cfg);
  assert.deepEqual(value, { ok: 2 }); // fence repaired on attempt 2
  assert.equal(attempts, 2);
  assert.equal(n, 2);
});

test("generateJson gives up after maxAttempts with a capped error", async () => {
  const fetchImpl: FetchLike = async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: "nope not json" } }] }), { status: 200 });
  await assert.rejects(
    () => generateJson({ system: "s", user: "u", fetchImpl }, cfg),
    /valid JSON after 2 attempt/
  );
});

test("chatCompletion surfaces HTTP errors verbatim (fail-loud, Â§reliability)", async () => {
  const fetchImpl: FetchLike = async () => new Response("model file missing", { status: 500 });
  await assert.rejects(() => chatCompletion({ messages: [] }, cfg, fetchImpl), /HTTP 500.*model file missing/);
});

test("createLocalAICall delegates (system,user) and returns the content string", async () => {
  const calls: { url?: string; init?: RequestInit }[] = [];
  const aiCall = createLocalAICall(cfg, { fetchImpl: okFetch({ choices: [{ message: { content: "done" } }] }, calls) });
  const out = await aiCall("system prompt", "user prompt");
  assert.equal(out, "done");
  const body = JSON.parse(String(calls[0].init?.body));
  assert.equal(body.messages[0].role, "system");
  assert.equal(body.messages[0].content, "system prompt");
});

test("abort signal is passed through (bounded loops can cancel)", async () => {
  let seen: AbortSignal | null | undefined;
  const fetchImpl: FetchLike = async (_url, init) => {
    seen = init?.signal;
    return new Response(JSON.stringify({ choices: [{ message: { content: "x" } }] }), { status: 200 });
  };
  const ac = new AbortController();
  await chatCompletion({ messages: [], signal: ac.signal }, cfg, fetchImpl);
  assert.equal(seen, ac.signal);
});

test("ETA math matches research Â§3' (15 scenes @ 25-32 tok/s â‰ˆ 16-25 min)", () => {
  const lo = estimateLessonEtaSeconds({ scenes: 15, tokPerSec: 25 });
  const hi = estimateLessonEtaSeconds({ scenes: 15, tokPerSec: 32 });
  assert.ok(lo >= 936 && lo <= 1500, `lo=${lo}`);
  assert.ok(hi >= 732 && hi <= 1200, `hi=${hi}`);
  assert.match(formatEta(lo), /min/);
  assert.equal(formatEta(0), "unknown");
});
