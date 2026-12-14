/** The scheduler is pure and deterministic — the intervals must obey SM-2 shape:
 *  new → learning (minutes) → graduated (days) → review (ease-scaled),
 *  and a lapse drops the ease and relearns at the 10-minute step. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { newCardState, schedule } from "../src/agent/scheduler.js";

test("a new card learns in minutes before its first real interval", () => {
  const first = schedule(newCardState(), "good");
  assert.equal(first.next.state, "learning");
  assert.ok(first.dueInDays <= 1 / 144, "first success is minutes, not days");
  const graduated = schedule(first.next, "good");
  assert.equal(graduated.next.state, "review");
  assert.ok(graduated.dueInDays >= 1, "graduation is at least a day");
});

test("a lapse relearns at the 10-minute step and lowers ease", () => {
  let s = newCardState();
  s = schedule(s, "good").next;
  s = schedule(s, "good").next; // now in review with a real interval
  const intervalBefore = s.interval;
  assert.ok(intervalBefore >= 1);
  const lapsed = schedule(s, "again");
  assert.equal(lapsed.next.state, "learning");
  assert.equal(lapsed.next.lapses, 1);
  assert.ok(Math.abs(lapsed.dueInDays - 10 / 1440) < 1e-9, "lapse relearns at the 10-minute step");
  assert.ok(lapsed.next.ease < s.ease, "a miss lowers ease");
});

test("easy outruns hard in review", () => {
  let s = newCardState();
  s = schedule(s, "good").next;
  s = schedule(s, "good").next;
  const hard = schedule(s, "hard");
  const easy = schedule(s, "easy");
  assert.ok(easy.dueInDays > hard.dueInDays, "easy stretches the interval more than hard");
});

test("cue choice is weighted but every cue stays eligible", async () => {
  const { pickCueIndex } = await import("../src/agent/scheduler.js");
  const counts = new Array(40).fill(0);
  for (let i = 0; i < 4000; i++) counts[pickCueIndex(3, [4, 1, 1])]++;
  assert.ok(counts[0]! > counts[1]! && counts[0]! > counts[2]!, "the weakest cue is favoured");
  assert.ok(counts[1]! > 0 && counts[2]! > 0, "no cue is starved");
});