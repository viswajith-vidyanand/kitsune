/**
 * Unit + route tests for hardware detection, model compatibility recommendations,
 * GGUF discovery, CORS headers (for packaged kitsune.exe WebView), provider switching,
 * richer module outlines, and playable video scenes.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { SystemInfo } from "@kitsune/core";
import { createEngine } from "../src/routes.js";
import { openDb, type EngineStorage } from "../src/storage.js";
import { loadConfig, type EngineConfig } from "../src/config.js";
import { ENGINE_HOME } from "../src/paths.js";
import { assessCompatibility, buildRecommendations, discoverLocalModels } from "../src/models.js";
import { ensureRichOutline, outlineSchema } from "../src/agent/pipeline.js";
import { buildModule } from "../src/agent/scenes.js";

let server: ReturnType<typeof createEngine>;
let store: EngineStorage;
let cfg: EngineConfig;
let base: string;
let dir: string;
let prevProvidersRaw: string | null = null;

before(async () => {
  try {
    prevProvidersRaw = await readFile(path.join(ENGINE_HOME, "providers.json"), "utf8");
  } catch {
    prevProvidersRaw = null;
  }
  dir = await mkdtemp(path.join(tmpdir(), "kitsune-models-"));
  process.env.LEARNSMITH_DB = path.join(dir, "test.sqlite");
  process.env.KITSUNE_MODELS_DIR = path.join(dir, "models");
  store = openDb();
  cfg = { ...loadConfig(), port: 0, modelBaseUrl: "http://127.0.0.1:9/v1", modelName: "test-model", contextLen: 8192 };
  server = createEngine(cfg, store);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  base = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  store.close();
  await rm(dir, { recursive: true, force: true });
  const pFile = path.join(ENGINE_HOME, "providers.json");
  if (prevProvidersRaw != null) await writeFile(pFile, prevProvidersRaw, "utf8");
  else await rm(pFile, { force: true }).catch(() => {});
});

test("CORS headers and OPTIONS preflight work for packaged tauri.localhost WebView", async () => {
  const pre = await fetch(`${base}/api/system/info`, { method: "OPTIONS" });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), "*");

  const r = await fetch(`${base}/api/system/info`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  const sys = (await r.json()) as SystemInfo;
  assert.ok(sys.ramGb > 0 && sys.cores >= 1);
});

test("compatibility + catalog pick right model per hardware tier", () => {
  const laptop6gb: SystemInfo = { gpu: "RTX 3060 Laptop", vramGb: 6, ramGb: 16, cpu: "Ryzen 9", cores: 16, freeDiskGb: 40 };
  const rec6 = buildRecommendations(laptop6gb, []);
  const picked6 = rec6.find((m) => m.recommended);
  assert.equal(picked6?.id, "qwen3-8b-q4_k_m");

  const lowRamCpu: SystemInfo = { gpu: "Integrated", vramGb: null, ramGb: 6, cpu: "i5", cores: 4, freeDiskGb: 10 };
  const recCpu = buildRecommendations(lowRamCpu, []);
  const pickedCpu = recCpu.find((m) => m.recommended);
  assert.equal(pickedCpu?.id, "qwen3-1.7b-q4_k_m");
  assert.equal(assessCompatibility(9, lowRamCpu).compatibility, "too-heavy");
});

test("discoverLocalModels finds GGUFs in KITSUNE_MODELS_DIR and routes expose catalog", async () => {
  const modelDir = process.env.KITSUNE_MODELS_DIR!;
  await mkdir(modelDir, { recursive: true });
  const fakeGguf = path.join(modelDir, "qwen3-4b-q4_k_m.gguf");
  await writeFile(fakeGguf, Buffer.alloc(1024)); // tiny file skipped by >100MB filter
  const sys: SystemInfo = { gpu: "Test", vramGb: 8, ramGb: 16, cpu: "CPU", cores: 8, freeDiskGb: 50 };
  const smallScan = await discoverLocalModels(sys, cfg);
  assert.equal(smallScan.some((m) => m.path === fakeGguf), false, "ignores stub <100MB files");

  const catRes = await fetch(`${base}/api/models/catalog`);
  assert.equal(catRes.status, 200);
  const cat = (await catRes.json()) as { catalog: { id: string; url: string }[] };
  assert.ok(cat.catalog.length >= 4);
});

test("ensureRichOutline expands minimalist 8B plans with worked examples + explore + quiz", () => {
  const thin = outlineSchema.parse({
    title: "Feedback",
    description: "Amp feedback",
    modules: [
      { id: "m1", title: "Negative Feedback", summary: "Gain stability", scenes: [{ type: "slide", title: "Intro", teaches: "Def" }] }
    ]
  });
  const rich = ensureRichOutline(thin, "standard");
  assert.ok(rich.modules[0]!.scenes.length >= 4);
  assert.ok(rich.modules[0]!.scenes.some((s) => s.type === "quiz"));
  assert.ok(rich.modules[0]!.scenes.some((s) => s.type === "video" || s.type === "interactive"));
});

test("buildModule generates runnable video scene content for VideoScene", async () => {
  const mod = {
    id: "m1",
    title: "Feedback",
    summary: "Loops",
    scenes: [{ type: "video" as const, title: "Loop walkthrough", teaches: "Trace feedback factor beta" }]
  };
  const built = await buildModule(mod, async () => "First sentence. Second sentence. Third sentence. Fourth sentence.");
  assert.equal(built.failures.length, 0);
  const sc = built.scenes[0]!.scene as { type: string; content: { clipTitle: string; transcript: string } };
  assert.equal(sc.type, "video");
  assert.match(sc.content.transcript, /First sentence/);
});

test("providers POST activate switches in-memory config cleanly", async () => {
  const r = await fetch(`${base}/api/providers`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id: "openai-test",
      name: "OpenAI Test",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "sk-test-secret",
      models: ["gpt-4o-mini"],
      activate: true,
      contextLen: 32768
    })
  });
  assert.equal(r.status, 200);
  const body = (await r.json()) as { ok: boolean; activeModel: string; registry: { providers: { id: string; hasKey: boolean }[] } };
  assert.equal(body.ok, true);
  assert.equal(body.activeModel, "gpt-4o-mini");
  assert.equal(cfg.modelName, "gpt-4o-mini");
  assert.equal(cfg.contextLen, 32768);
  assert.equal(cfg.apiKey, "sk-test-secret");
  // never echo secret key back over HTTP
  assert.equal("apiKey" in (body.registry.providers.find((p) => p.id === "openai-test") ?? {}), false);
});
