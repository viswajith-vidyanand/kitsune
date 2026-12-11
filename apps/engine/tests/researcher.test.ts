/** Step 10 tests — search fail-soft + research brief assembly (offline, no network). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { searxSearch, researchTopic } from "../src/agent/researcher.js";

test("searxSearch: JSON results mapped; failure → empty (fail-soft)", async () => {
  const ok = await searxSearch("clipper", "http://127.0.0.1:9");
  assert.deepEqual(ok, []); // connection refused → []
  const inst = "http://localhost:9";
  const again = await searxSearch("clipper", inst);
  assert.deepEqual(again, []);
});

test("researchTopic: no instances → empty brief, no throw", async () => {
  const r = await researchTopic("ECT281");
  assert.deepEqual(r.sources, []);
  assert.equal(r.query, "ECT281");
});

test("researchTopic: stubbed fetch → search results are fetched into the brief", async () => {
  const real = globalThis.fetch;
  let call = 0;
  globalThis.fetch = (async () => {
    call += 1;
    if (call === 1) {
      return new Response(
        JSON.stringify({ results: [{ title: "Feedback amplifiers", url: "https://a.example/x", content: "snippet" }] }),
        { status: 200 }
      );
    }
    return new Response(
      `<!doctype html><html><head><title>Feedback</title></head><body><article><h1>Feedback amplifiers</h1><p>Negative feedback reduces the closed-loop gain of an amplifier but improves its bandwidth, linearity and stability. The loop gain determines how strongly the output is sampled and returned to the input, and the desensitivity factor quantifies the tradeoff in a series-shunt topology.</p><p>Stability margins matter at high frequencies where the phase shift reaches one hundred eighty degrees and the loop gain is still greater than one.</p></article></body></html>`,
      { status: 200 }
    );
  }) as never;

  try {
    const r = await researchTopic("feedback amplifiers", { instances: ["http://stub.invalid"] });
    assert.equal(call, 2, "one search call + one page fetch");
    assert.equal(r.sources.length, 1);
    assert.equal(r.sources[0].url, "https://a.example/x");
    assert.match(r.text, /Negative feedback reduces the closed-loop gain/);
  } finally {
    globalThis.fetch = real;
  }
});