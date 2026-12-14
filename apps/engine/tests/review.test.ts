/** Review derivation — the learner's wrong answers become review spots,
 *  confident misses rank first, and the planner prompt quotes their words. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/storage.js";
import { collectReviewSpots, weakSpotsPrompt } from "../src/agent/review.js";

test("wrong answers with reasoning become review spots, confident first", () => {
  const storage = openDb(":memory:");
  storage.lessons.add({ id: "les_1", title: "Amplifiers", description: "", dsl: { modules: [{ id: "m1", title: "Feedback", scenes: [{ id: "s1", title: "Negative feedback" }, { id: "s2", title: "Loop gain" }] }] } });

  // a confident miss (a misconception — repair first) and a hesitant miss
  storage.progress.set("les_1", "s1", true, 0, { reasoning: "I thought feedback raises gain", confidence: 2, correct: false });
  storage.progress.set("les_1", "s2", true, 0, { reasoning: "not sure", confidence: 0, correct: false });
  // a right answer and a plain slide must never surface
  storage.progress.set("les_1", "s3", true, 1, { reasoning: "obvious", confidence: 2, correct: true });

  const spots = collectReviewSpots(storage);
  assert.equal(spots.length, 2);
  assert.equal(spots[0]!.sceneTitle, "Negative feedback");
  assert.equal(spots[0]!.confidence, "confident");
  assert.equal(spots[0]!.reasoning, "I thought feedback raises gain");
  assert.equal(spots[1]!.sceneTitle, "Loop gain");
  assert.equal(spots[1]!.confidence, "guessing");
  storage.close();
});

test("weakSpotsPrompt quotes the learner's words for the planner", () => {
  const prompt = weakSpotsPrompt([
    { lessonId: "les_1", lessonTitle: "Amplifiers", sceneId: "s1", sceneTitle: "Negative feedback", reasoning: "feedback raises gain", confidence: "confident" }
  ]);
  assert.match(prompt, /Negative feedback \(Amplifiers\)/);
  assert.match(prompt, /they believed: "feedback raises gain"/);
  assert.match(prompt, /weave them into the plan as repair points/);
});

test("no wrong answers — no review spots, no prompt", () => {
  const storage = openDb(":memory:");
  storage.progress.set("les_1", "s1", true, 1, { reasoning: "fine", confidence: 2, correct: true });
  assert.deepEqual(collectReviewSpots(storage), []);
  assert.equal(weakSpotsPrompt([]), "");
  storage.close();
});