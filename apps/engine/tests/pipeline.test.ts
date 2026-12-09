/**
 * Step 5b/6 tests — outline schema validation, goal building (skills injected),
 * module queue transitions, and document-text roundtrip for planning.
 * The OMA+llama-server path is smoke-verified live (smoke/oma.ts proved it);
 * these tests own the deterministic logic.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { outlineSchema, moduleSchema, buildGoal, moduleManifest } from "../src/agent/pipeline.js";
import { initModules, transition, nextToBuild, readModules } from "../src/agent/queue.js";
import { openDb, type EngineStorage } from "../src/storage.js";

test("outlineSchema: valid outline parses; violations name the path", () => {
  const ok = outlineSchema.parse({
    title: "ECT281",
    description: "prep",
    modules: [
      {
        id: "M1",
        title: "Wave shaping",
        summary: "clippers",
        scenes: [{ type: "slide", title: "Series clipper", teaches: "derive the output" },
                 { type: "quiz", title: "Ripple check", teaches: "identify half vs full wave" }]
      }
    ]
  });
  assert.equal(ok.modules[0].scenes.length, 2);
  assert.throws(() => outlineSchema.parse({ title: "x", description: "y", modules: [] }), /modules/);
  assert.throws(
    () => moduleSchema.parse({ id: "M", title: "t", summary: "s", scenes: [{ type: "dance", title: "x", teaches: "y" }] }),
    /invalid_value/
  );
});

test("buildGoal: requirement + materials + skills injected", () => {
  const skills = [
    { id: "exam-prep", name: "exam-prep", description: "Exam mode", body: "Weight by past papers.", file: "" }
  ];
  const goal = buildGoal({
    requirement: "Teach ECT281 for the KTU minor exam",
    docs: [{ name: "m1.pdf", text: "Clippers cut peaks." }],
    skills
  });
  assert.match(goal, /Teach ECT281/);
  assert.match(goal, /### m1\.pdf/);
  assert.match(goal, /Clippers cut peaks\./);
  assert.match(goal, /## Teaching skills/);
  assert.match(goal, /Weight by past papers\./);
});

test("moduleManifest: per-module ETAs from the measured tok/s", () => {
  const outline = outlineSchema.parse({
    title: "t", description: "d",
    modules: [
      { id: "M1", title: "a", summary: "s", scenes: [{ type: "slide", title: "x", teaches: "y" }] },
      { id: "M2", title: "b", summary: "s", scenes: Array.from({ length: 4 }, () => ({ type: "quiz" as const, title: "q", teaches: "c" })) }
    ]
  });
  const m = moduleManifest(outline, 40);
  assert.equal(m.length, 2);
  assert.equal(m[0].scenes, 1);
  assert.equal(m[1].scenes, 4);
  assert.ok(m[1].etaSeconds > m[0].etaSeconds, "bigger module costs more — honestly priced");
});

test("module queue: planned → module 1 preparing first (class begins fast)", () => {
  const store = openDb(":memory:");
  store.jobs.add("job-q", "classroom");
  const mods = initModules(store, "job-q", [
    { index: 0, id: "M1", title: "Wave shaping", scenes: 4 },
    { index: 1, id: "M2", title: "Feedback", scenes: 6 }
  ]);
  assert.deepEqual(mods.map((m) => m.state), ["planned", "planned"]);
  assert.equal(nextToBuild(mods)?.id, "M1");
  const building = transition(store, "job-q", 0, "preparing");
  assert.equal(nextToBuild(building)?.id, "M1");
  const ready = transition(store, "job-q", 0, "ready");
  assert.equal(nextToBuild(ready)?.id, "M2", "prefetch moves to the next module");
  const back = readModules({ progress_json: "{}" });
  assert.equal(back.length, 0);
  store.close();
});

test("document text is persisted for planning (upload → text roundtrip)", () => {
  const store = openDb(":memory:");
  store.documents.add({ id: "d1", originalName: "m2.txt", bytes: 42, mime: "text/plain", status: "ready", text: "Cascaded gain is the product." });
  const row = store.documents.get("d1") as { text: string };
  assert.equal(row.text, "Cascaded gain is the product.");
  store.close();
});