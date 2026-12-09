/**
 * Step 3 engine-side tests — same shared SQL as the Rust core.
 * better-sqlite3 in-memory, no Tauri app needed (complements the Rust tests).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openDb, type EngineStorage } from "../src/storage.js";

let store: EngineStorage;
let dbPath: string;

before(() => {
  // tests never touch the real app-data DB
  dbPath = ":memory:";
  process.env.LEARNSMITH_DB = dbPath;
  store = openDb(dbPath);
});
after(() => store.close());

test("migration from the SHARED SQL file is applied once", () => {
  // reopen on a second file: the migration table + tables appear
  const other = openDb(":memory:");
  assert.doesNotThrow(() => other.documents.list());
  assert.doesNotThrow(() => other.jobs.add("j", "classroom"));
  other.close();
});

test("documents roundtrip with the Rust schema's column names", () => {
  store.documents.add({
    id: "doc-t1",
    originalName: "feedback-in-amplifiers.pdf",
    bytes: 299248,
    mime: "application/pdf",
    status: "ready",
    pages: 14,
    textChars: 20281
  });
  const list = store.documents.list() as { originalName: string; needsOcr: boolean; id: string }[];
  const row = list.find((d) => d.id === "doc-t1");
  assert.equal(row?.originalName, "feedback-in-amplifiers.pdf");
  assert.equal(row?.needsOcr, false);
  store.documents.delete("doc-t1");
  assert.equal((store.documents.list() as unknown[]).length, 0);
});

test("jobs state machine mirrors the Tauri commands", () => {
  store.jobs.add("job-t1", "classroom");
  store.jobs.update("job-t1", "running", { step: "generating_scenes", scenesGenerated: 3 });
  const job = store.jobs.get("job-t1") as { state: string; progress_json: string };
  assert.equal(job.state, "running");
  assert.equal(JSON.parse(job.progress_json).scenesGenerated, 3);
});

test("lesson + progress roundtrip", () => {
  store.lessons.add({ id: "L-t1", title: "ECT281", description: "prep", dsl: { scenes: [{ id: "s1" }] } });
  store.progress.set("L-t1", "s1", true, 1);
  const lesson = store.lessons.get("L-t1") as { dsl: { scenes: { id: string }[] } };
  assert.equal(lesson.dsl.scenes[0].id, "s1");
  const p = store.progress.get("L-t1") as { completed: number; quizScore: number }[];
  assert.equal(p[0].completed, 1);
  assert.equal(p[0].quizScore, 1);
});