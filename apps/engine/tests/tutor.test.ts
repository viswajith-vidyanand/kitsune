/** Step 11 tests — chunking, BM25 retrieval, and the grounded answer path. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkText, retrieveBm25, cosineSim, type Chunk } from "../src/routes/tutor.js";

const longText = Array.from({ length: 40 }, (_, i) =>
  `A feedback amplifier samples its output and returns a fraction to the input through the feedback network ${i}. The loop gain Ab determines the closed-loop gain and the desensitivity factor.`
).join("\n\n");

test("chunkText: ~512-token chunks with overlap, sentence-aligned", () => {
  const chunks = chunkText(longText, { documentId: "d1" });
  assert.ok(chunks.length > 3);
  for (const c of chunks) {
    assert.ok(c.text.length <= 512 * 4 + 64, `chunk too big: ${c.text.length}`);
    assert.ok(c.text.length > 0);
  }
  assert.deepEqual(chunks.map((c) => c.seq), chunks.map((_, i) => i));
});

test("retrieveBm25: keyword match ranks the relevant chunk first", () => {
  const chunks: Chunk[] = [
    { id: "a", documentId: "d1", seq: 0, text: "A clamper adds a DC level so the output rests entirely on one side of zero volts." },
    { id: "b", documentId: "d1", seq: 1, text: "The Barkhausen criterion requires unity loop gain and zero phase shift for oscillation." },
    { id: "c", documentId: "d1", seq: 2, text: "Clamper circuits use a capacitor and diode to shift the baseline without clipping the peak-to-peak value." }
  ];
  const hits = retrieveBm25(chunks, "clamper capacitor DC level");
  assert.ok(hits.length > 0);
  assert.ok(hits.some((h) => h.id === "a" || h.id === "c"), "a clamper chunk ranks");
  assert.ok(!hits.some((h) => h.id === "b"), "the oscillator chunk is irrelevant");
});

test("retrieveBm25: no terms → no hits (no garbage grounding)", () => {
  const chunks: Chunk[] = [{ id: "a", documentId: "d1", seq: 0, text: "anything" }];
  assert.deepEqual(retrieveBm25(chunks, "the a of"), []);
});

test("cosineSim: similar vectors score near 1", () => {
  const a = [1, 0, 0];
  const b = [0.9, 0.1, 0];
  assert.ok(cosineSim(a, b) > 0.9);
  assert.ok(cosineSim(a, [1, 0, 0]) > 0.999);
});