/**
 * Step 7 tests — scripted AICallFn (no model, no network): a module builds to
 * DSL scenes; a scene failure keeps the module's completed scenes and reports
 * `scene:{i}` coordinates; video scenes map to slides with the clip brief.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModule, sanitizeQuiz, toSceneOutline, type SceneSpec } from "../src/agent/scenes.js";
import type { AICallFn } from "@openmaic/generation";

/** Scripted responder: valid content/actions JSON per prompt kind.
 *  `failQuiz` makes every quiz-prompt call fail persistently (the engine may
 *  retry internally; prompt-typed failure is the deterministic knob). */
function scriptedAi(opts: { failQuiz?: boolean } = {}): AICallFn {
  return async (system, user) => {
    const isQuiz = /Quiz Content Generator/i.test(system) && /content/i.test(system);
    if (opts.failQuiz && isQuiz) throw new Error("model 500");
    if (/content/i.test(system)) {
      if (isQuiz) {
        // the engine's quiz prompt asks for a JSON ARRAY of questions
        return JSON.stringify([
          {
            type: "single",
            question: "A series clipper removes which half-cycle?",
            options: ["Positive", "Negative", "Both", "Neither"],
            answer: "A",
            analysis: "The diode conducts on the half-cycle it faces, removing the other."
          }
        ]);
      }
      return JSON.stringify({
        type: "slide",
        title: "Series clipper",
        elements: [
          { type: "text", left: 8, top: 12, width: 84, height: 12, text: "A series clipper clips one half-cycle." },
          { type: "latex", left: 8, top: 40, width: 84, height: 20, latex: "V_o = V_i - V_\\gamma" }
        ]
      });
    }
    return JSON.stringify([{ type: "speech", text: "Watch the diode block the negative half." }]);
  };
}

const module2 = {
  id: "M2",
  title: "Wave shaping",
  summary: "Clippers and clampers",
  scenes: [
    { type: "slide" as const, title: "Series clipper", teaches: "Derive the output waveform" },
    { type: "quiz" as const, title: "Clipper check", teaches: "Identify the clipped half-cycle" }
  ]
};

test("toSceneOutline: quiz config + video → slide-with-clip mapping", () => {
  const slide = toSceneOutline(module2, module2.scenes[0], 0);
  assert.equal(slide.type, "slide");
  assert.equal(slide.id, "M2-s1");

  const quiz = toSceneOutline(module2, module2.scenes[1], 1);
  assert.equal(quiz.type, "quiz");
  assert.ok((quiz as { quizConfig?: { questionCount: number } }).quizConfig?.questionCount === 3);

  const video = toSceneOutline(module2, { type: "video", title: "Clipper demo", teaches: "Watch a clipper in a circuit" }, 2);
  assert.equal(video.type, "slide");
  assert.match(String(video.description), /embeds a matching video segment/);
});

test("buildModule: scripted module builds both scenes (DSL objects returned)", async () => {
  const r = await buildModule(module2, scriptedAi());
  assert.equal(r.failures.length, 0, JSON.stringify(r.failures));
  assert.equal(r.scenes.length, 2);
  assert.ok(r.scenes[0].scene, "scene object present for the renderer");
});

test("sanitizeQuiz: a question with no answer key can never be graded, so it is dropped", () => {
  const scene = {
    id: "s",
    type: "quiz",
    title: "Check",
    content: {
      questions: [
        { type: "single", question: "What does negative feedback do?", options: ["A", "B"], answer: "A" },
        { type: "single", question: "Why is verification the only proof?", options: ["A", "B"] }, // no answer
        { type: "text", question: "Explain the loop." } // no answer either
      ]
    }
  };
  const { scene: cleaned, dropped } = sanitizeQuiz(scene);
  assert.equal(dropped, 2);
  assert.equal((cleaned as { content: { questions: unknown[] } }).content.questions.length, 1);
  // the surviving question keeps its answer key
  assert.equal((cleaned as { content: { questions: { answer?: string }[] } }).content.questions[0]!.answer, "A");
});

test("sanitizeQuiz: non-quiz scenes and already-clean quizzes pass through untouched", () => {
  assert.equal(sanitizeQuiz({ type: "slide", content: {} }).dropped, 0);
  assert.equal(sanitizeQuiz(undefined).dropped, 0);
  const ok = { type: "quiz", content: { questions: [{ question: "q", answer: "A" }] } };
  assert.equal(sanitizeQuiz(ok).dropped, 0);
  assert.equal((sanitizeQuiz(ok).scene as { content: { questions: unknown[] } }).content.questions.length, 1);
});

test("buildModule: a persistently failing scene is reported with coordinates and does not kill the module", async () => {
  const r = await buildModule(module2, scriptedAi({ failQuiz: true }));
  assert.ok(r.scenes.length >= 1, "the completed slide survives");
  assert.equal(r.failures.length, 1);
  assert.match(r.failures[0].error, /^scene:\d+:/, "error carries scene:{i}: coordinates");
});

test("buildModule: events stream for the Now screen", async () => {
  const events: string[] = [];
  await buildModule(module2, scriptedAi(), { onEvent: (e) => events.push(`${e.type}:${e.index}`) });
  assert.deepEqual(events, ["scene:start:0", "scene:done:0", "scene:start:1", "scene:done:1"]);
});