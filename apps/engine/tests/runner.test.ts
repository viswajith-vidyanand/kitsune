/**
 * Step 7 runner test â€” the background staggered builder with a SCRIPTED model
 * (monkey-patched aiCall via the runner's buildModule path): job transitions
 * planned â†’ preparing â†’ ready, lesson persisted per module, job ends succeeded.
 * The real-model run is smoke-verified live (smoke/generate.ts).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { GenerationRunner } from "../src/agent/runner.js";
import { readModules } from "../src/agent/queue.js";
import { openDb, type EngineStorage } from "../src/storage.js";
import { TeacherEventBus } from "../src/teacher/events.js";
import type { EngineConfig } from "../src/config.js";
import * as scenesModule from "../src/agent/scenes.js";

let store: EngineStorage;
let dir: string;

const cfg: EngineConfig = {
  port: 0,
  modelBaseUrl: "http://127.0.0.1:9/v1",
  modelName: "test",
  contextLen: 512,
  requestTimeoutMs: 1000
};

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "kitsune-runner-"));
  process.env.LEARNSMITH_DB = path.join(dir, "test.sqlite");
  store = openDb();
});

after(() => {
  store.close();
  return rm(dir, { recursive: true, force: true });
});

test("runner: 2-module outline builds serially, lesson persists, job succeeds", async () => {
  // scripted module builder injected â€” no model, no network; fires the same
  // events the real builder does so the teacher-event assertions hold
  const stub = async (
    module: { id: string; scenes: unknown[] },
    _aiCall: unknown,
    opts?: { onEvent?: (e: { type: string; index: number; title: string }) => void }
  ) => ({
    moduleId: module.id,
    scenes: module.scenes.map((spec, i) => {
      opts?.onEvent?.({ type: "scene:done", index: i, title: String((spec as { title?: string }).title ?? "scene") });
      return { spec, index: i, scene: { id: `${module.id}-scene-${i + 1}`, type: "slide" } };
    }),
    failures: []
  });

  const bus = new TeacherEventBus();
  const events: string[] = [];
  bus.subscribe((e) => events.push(e.type));
  const runner = new GenerationRunner(store, cfg, bus, { buildModuleFn: stub as never });

  const outline = {
    title: "ECT281",
    description: "exam prep",
    modules: [
      { id: "M1", title: "Wave shaping", summary: "clippers", scenes: [{ type: "slide" as const, title: "a", teaches: "x" }] },
      { id: "M2", title: "Feedback", summary: "topologies", scenes: [{ type: "quiz" as const, title: "b", teaches: "y" }] }
    ]
  };

  store.jobs.add("job-r1", "classroom");
  runner.start("job-r1", { outlineId: "out_r1", outline });
  // the runner is async but detached â€” wait for the terminal state
  for (let i = 0; i < 40; i++) {
    const job = store.jobs.get("job-r1") as { state: string } | undefined;
    if (job?.state === "succeeded" || job?.state === "failed") break;
    await new Promise((r) => setTimeout(r, 100));
  }

  const job = store.jobs.get("job-r1") as { state: string; result_json: string | null } | undefined;
  assert.equal(job?.state, "succeeded", `job ended: ${job?.state}`);
  const result = JSON.parse(job!.result_json!);
  assert.ok(result.lessonId.startsWith("les_"));

  // both modules ready, lesson persisted with both modules' scenes
  const modules = readModules(job as unknown as { progress_json: string });
  assert.deepEqual(modules.map((m) => m.state), ["ready", "ready"]);
  const lesson = store.lessons.get(result.lessonId) as { dsl?: { modules?: unknown[] } } | undefined;
  assert.equal(lesson?.dsl?.modules?.length, 2);

  // the sprite got its cues
  assert.ok(events.includes("speech"), "teacher narrated the start");
  assert.ok(events.includes("point"), "teacher pointed at a finished scene");
});