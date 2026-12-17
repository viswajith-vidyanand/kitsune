/** The knowledge graph is derived on every read — these pins keep it honest:
 *  structure from the lesson trees, strength ONLY from the learner's answers,
 *  carry-edges only when a topic genuinely repeats, weak spots as real nodes. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/storage.js";
import { buildGraph, topicOverlap } from "../src/agent/graph.js";

const seed = (
  storage: ReturnType<typeof openDb>,
  lessons: { id: string; title: string; modules: { id: string; title: string; scenes: { id: string; type: string; title: string }[] }[] }[]
) => {
  for (const l of lessons) {
    storage.lessons.add({ id: l.id, title: l.title, description: "", dsl: { modules: l.modules } });
  }
};

test("lessons, modules and scenes become the structural tree", () => {
  const storage = openDb(":memory:");
  seed(storage, [
    {
      id: "les_1",
      title: "Amplifiers",
      modules: [{ id: "m1", title: "Feedback", scenes: [{ id: "s1", type: "quiz", title: "Negative feedback" }, { id: "s2", type: "slide", title: "Loop gain" }] }]
    }
  ]);
  const g = buildGraph(storage);
  assert.equal(g.counts.lessons, 1);
  assert.equal(g.counts.modules, 1);
  assert.equal(g.counts.scenes, 2);
  const lesson = g.nodes.find((n) => n.kind === "lesson")!;
  const module = g.nodes.find((n) => n.kind === "module")!;
  assert.equal(module.parent, lesson.id);
  const scenes = g.nodes.filter((n) => n.kind === "scene");
  assert.deepEqual(scenes.map((s) => s.parent), [module.id, module.id]);
  const structural = g.edges.filter((e) => e.kind === "structure");
  assert.equal(structural.length, 3, "lesson→module plus module→each scene");
  storage.close();
});

test("node strength comes only from the learner's answers", () => {
  const storage = openDb(":memory:");
  seed(storage, [
    {
      id: "les_1",
      title: "Amplifiers",
      modules: [{ id: "m1", title: "Feedback", scenes: [{ id: "s1", type: "quiz", title: "Negative feedback" }, { id: "s2", type: "quiz", title: "Loop gain" }] }]
    }
  ]);
  storage.progress.set("les_1", "s1", true, 1, { correct: true, confidence: 2 });
  storage.progress.set("les_1", "s2", true, 0, { correct: false, confidence: 0, reasoning: "guessed" });
  const g = buildGraph(storage);
  const byId = (id: string) => g.nodes.find((n) => n.id.endsWith(id))!;
  assert.equal(byId(":s1").strength, "strong");
  assert.equal(byId(":s2").strength, "weak");
  assert.equal(g.counts.visited, 2);
  // a wrong answer also becomes a weak node carrying the learner's words
  assert.equal(g.counts.weak, 1);
  const weak = g.nodes.find((n) => n.kind === "weak")!;
  assert.equal(weak.reasoning, "guessed");
  assert.equal(weak.confidence, "guessing");
  storage.close();
});

test("the same topic in two classrooms gets a carry edge; different topics don't", () => {
  const storage = openDb(":memory:");
  seed(storage, [
    { id: "les_1", title: "A", modules: [{ id: "m1", title: "Feedback", scenes: [{ id: "s1", type: "quiz", title: "Negative feedback loops" }] }] },
    { id: "les_2", title: "B", modules: [{ id: "m1", title: "Control", scenes: [{ id: "s9", type: "quiz", title: "negative feedback loops again" }] }] },
    { id: "les_3", title: "C", modules: [{ id: "m1", title: "Power", scenes: [{ id: "s7", type: "quiz", title: "Rectifier ripple factor" }] }] }
  ]);
  const g = buildGraph(storage);
  const carry = g.edges.filter((e) => e.kind === "carry");
  assert.equal(carry.length, 1, "only the shared topic carries over");
  assert.ok(carry[0]!.source.includes("les_1") && carry[0]!.target.includes("les_2"));
  assert.ok(topicOverlap("Negative feedback loops", "negative feedback loops again") >= 2);
  assert.ok(topicOverlap("Negative feedback loops", "Rectifier ripple factor") < 2);
  storage.close();
});

test("outline-only records that never became classrooms are skipped", () => {
  const storage = openDb(":memory:");
  storage.lessons.add({ id: "out_abc", title: "just a plan", description: "", dsl: { outline: { title: "x" } } });
  seed(storage, [{ id: "les_1", title: "A", modules: [] }]);
  const g = buildGraph(storage);
  assert.ok(!g.nodes.some((n) => n.id === "out_abc"), "bare outlines are not classrooms");
  storage.close();
});

test("colliding scene ids don't leak evidence across classrooms", () => {
  // the planner hands out identical scene ids to classrooms planned from the
  // same requirements: strength must follow the LESSON, not the scene id alone
  const storage = openDb(":memory:");
  seed(storage, [
    { id: "les_a", title: "A", modules: [{ id: "m1", title: "Feedback", scenes: [{ id: "scene-1", type: "quiz", title: "Negative feedback" }] }] },
    { id: "les_b", title: "B", modules: [{ id: "m1", title: "Feedback", scenes: [{ id: "scene-1", type: "quiz", title: "Negative feedback" }] }] }
  ]);
  storage.progress.set("les_a", "scene-1", true, 1, { correct: true, confidence: 2 });
  const g = buildGraph(storage);
  const scenes = g.nodes.filter((n) => n.kind === "scene");
  assert.equal(scenes.length, 2, "one node per (lesson, scene)");
  const inA = scenes.find((n) => n.lessonId === "les_a")!;
  const inB = scenes.find((n) => n.lessonId === "les_b")!;
  assert.equal(inA.strength, "strong");
  assert.equal(inB.strength, "unvisited", "the other classroom's answer must not bleed over");
  assert.equal(inA.engagements, 1);
  assert.equal(inB.engagements, 0);
  storage.close();
});