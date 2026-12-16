/** Classrooms whose build was interrupted must be recoverable, not invisible:
 *  an outline-only record shows as state=planned, a built one as ready, and a
 *  buildStarted marker (set when a resume kicks off) drops the ghost. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/storage.js";
import { collectReviewSpots } from "../src/agent/review.js";

test("an outline-only record is recoverable (state=planned); a built one is ready", async () => {
  const storage = openDb(":memory:");
  // a classroom that was planned but never built
  storage.lessons.add({
    id: "out_abc",
    title: "ECT281 Exam Prep",
    description: "",
    dsl: { outline: { title: "ECT281", modules: [{ id: "m1", title: "Feedback", scenes: [] }] } }
  });
  // a classroom that built
  storage.lessons.add({
    id: "les_def",
    title: "Built classroom",
    description: "",
    dsl: { modules: [{ id: "m1", title: "Clippers", scenes: [{ id: "s1", type: "slide", title: "Series clipper" }] }] }
  });

  const { handleListLessons } = await import("../src/routes.plan.js");
  const res = { writeHead() {}, end(body: string) { (res as unknown as { body: string }).body = body; } };
  await handleListLessons(res as unknown as Parameters<typeof handleListLessons>[0], { storage } as unknown as Parameters<typeof handleListLessons>[1]);
  const { lessons } = JSON.parse((res as unknown as { body: string }).body) as { lessons: { id: string; state: string; moduleCount: number; sceneCount: number }[] };

  const planned = lessons.find((l) => l.id === "out_abc");
  const ready = lessons.find((l) => l.id === "les_def");
  assert.ok(planned, "the interrupted classroom must not be invisible");
  assert.equal(planned!.state, "planned");
  assert.equal(planned!.moduleCount, 1);
  assert.equal(planned!.sceneCount, 0);
  assert.equal(ready!.state, "ready");
  assert.equal(ready!.sceneCount, 1);
  storage.close();
});

test("a resumed outline stops being listed as planned (no ghost)", async () => {
  const storage = openDb(":memory:");
  storage.lessons.add({
    id: "out_abc",
    title: "ECT281 Exam Prep",
    description: "",
    dsl: { outline: { title: "ECT281", modules: [{ id: "m1", title: "Feedback", scenes: [] }] }, buildStarted: true }
  });
  const { handleListLessons } = await import("../src/routes.plan.js");
  const res = { writeHead() {}, end(body: string) { (res as unknown as { body: string }).body = body; } };
  await handleListLessons(res as unknown as Parameters<typeof handleListLessons>[0], { storage } as unknown as Parameters<typeof handleListLessons>[1]);
  const { lessons } = JSON.parse((res as unknown as { body: string }).body) as { lessons: unknown[] };
  assert.equal(lessons.length, 0, "once a resume is kicked off the outline is no longer offered");
  storage.close();
});

test("review spots still feed the same recovery story", () => {
  const storage = openDb(":memory:");
  storage.progress.set("les_1", "s1", true, 0, { reasoning: "I thought feedback raises gain", confidence: 2, correct: false });
  const spots = collectReviewSpots(storage);
  assert.equal(spots.length, 1);
  assert.equal(spots[0]!.confidence, "confident");
  storage.close();
});