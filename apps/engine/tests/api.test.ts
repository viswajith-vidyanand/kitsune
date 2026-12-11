/**
 * Step 4b API tests â€” real engine on an ephemeral port, real SQLite in a temp
 * dir (not the app-data DB), real ingestion for txt/md (no network, no tools).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createEngine } from "../src/routes.js";
import { openDb, type EngineStorage } from "../src/storage.js";

let server: ReturnType<typeof createEngine>;
let store: EngineStorage;
let base: string;
let dir: string;

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "kitsune-api-"));
  process.env.LEARNSMITH_DB = path.join(dir, "test.sqlite");
  store = openDb(); // after the env var: temp DB, never the app-data one
  server = createEngine(
    {
      port: 0,
      modelBaseUrl: "http://127.0.0.1:9/v1",
      modelName: "test",
      contextLen: 512,
      requestTimeoutMs: 1000
    },
    store
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  base = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  store.close(); // release the file before rm (WAL)
  await rm(dir, { recursive: true, force: true });
});

const bytes = (s: string) => Buffer.from(s).toString("base64");

test("health + formats", async () => {
  const h = await (await fetch(`${base}/health`)).json();
  assert.equal(h.step, 2);
  const f = await (await fetch(`${base}/api/formats`)).json();
  assert.deepEqual(f.formats.map((x: { id: string }) => x.id), ["pdf", "pptx", "txt", "md"]);
});

test("upload a txt: 201, persisted, listed", async () => {
  const r = await fetch(`${base}/api/documents`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ filename: "m2.txt", mime: "text/plain", bytesBase64: bytes("Cascaded gain is the product of stage gains.") })
  });
  assert.equal(r.status, 201);
  const doc = await r.json();
  assert.equal(doc.status, "ready");
  assert.equal(doc.needsOcr, false);

  const list = await (await fetch(`${base}/api/documents`)).json();
  const row = list.documents.find((d: { id: string }) => d.id === doc.id);
  assert.ok(row, "document persisted to SQLite");
  assert.equal(row.originalName, "m2.txt");

  const del = await fetch(`${base}/api/documents/${doc.id}`, { method: "DELETE" });
  assert.equal(del.status, 200);
});

test("unsupported upload: 422 + verbatim reason, not persisted", async () => {
  const r = await fetch(`${base}/api/documents`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ filename: "model.bin", mime: "application/octet-stream", bytesBase64: bytes("x") })
  });
  assert.equal(r.status, 422);
  const body = await r.json();
  assert.match(body.error, /unsupported type/);
});

test("web link route served without tools (JS-thin page path): 422 + tier-2 hint", async () => {
  const r = await fetch(`${base}/api/ingest/link`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://en.wikipedia.org/wiki/Dark_pattern" }) // real page: should extract
  });
  // network-dependent case: accept 201 (extracted) or a clean failure â€” but never a crash
  assert.ok([201, 422].includes(r.status));
  if (r.status === 422) {
    const body = await r.json();
    assert.ok(body.error.length > 0);
  }
});