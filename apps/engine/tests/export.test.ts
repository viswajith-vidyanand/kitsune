/** Step 12 tests — export produces a study sheet and an offline HTML file. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { lessonToMarkdown, lessonToHtml, type LessonLike } from "../src/export.js";

const lesson = {
  id: "les_1",
  title: "Wave Shaping",
  description: "Clippers and clampers",
  dsl: {
    modules: [
      {
        id: "M1",
        title: "Clippers",
        summary: "Series and parallel",
        scenes: [
          {
            id: "s1",
            type: "slide",
            title: "Series clipper derivation",
            content: {
              canvas: { id: "c", elements: [{ type: "text", text: "A series clipper removes one half-cycle of the input waveform." }] }
            }
          },
          {
            id: "s2",
            type: "quiz",
            title: "Clipper check",
            content: {
              questions: [
                { question: "A series clipper removes which half-cycle?", options: ["Positive", "Negative"], answer: "A", analysis: "The diode conducts on the negative half." }
              ]
            }
          }
        ]
      }
    ]
  }
} as unknown as LessonLike;

test("lessonToMarkdown: full study sheet with derivations and quiz answers", () => {
  const md = lessonToMarkdown(lesson);
  assert.match(md, /# Wave Shaping/);
  assert.match(md, /## Module 1: Clippers/);
  assert.match(md, /### Series clipper derivation/);
  assert.match(md, /removes one half-cycle/);
  assert.match(md, /A series clipper removes which half-cycle/);
  assert.match(md, /Answer: A/);
  assert.match(md, /The diode conducts on the negative half/);
});

test("lessonToHtml: self-contained (no external refs) with the content", () => {
  const html = lessonToHtml(lesson);
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /Wave Shaping/);
  assert.match(html, /removes one half-cycle/);
  assert.ok(!/src=|@import|https?:\/\//i.test(html), "no external assets — offline-safe");
});