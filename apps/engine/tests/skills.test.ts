/**
 * Step 5 tests — skills loader (fixture dirs, no repo dependency) + teacher
 * event bus contract. OMA wiring is smoke-verified against the live server
 * (needs a model) — the constructor surface is exercised via createOma here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseSkillFile, loadSkills, skillSection, SkillError } from "../src/skills.js";
import { TeacherEventBus } from "../src/teacher/events.js";
import { createOma } from "../src/agent/oma.js";

test("parseSkillFile: frontmatter + body", () => {
  const skill = parseSkillFile(
    "exam-prep",
    "---\nname: exam-prep\ndescription: Exam mode\n---\n\nRule one.\nRule two.\n",
    "/skills/exam-prep/SKILL.md"
  );
  assert.equal(skill.name, "exam-prep");
  assert.equal(skill.description, "Exam mode");
  assert.equal(skill.body, "Rule one.\nRule two.");
});

test("parseSkillFile: missing fields fail with the field named", () => {
  assert.throws(() => parseSkillFile("bad", "---\nname: x\n---\nbody\n"), /needs 'description'/);
  assert.throws(() => parseSkillFile("bad", "no frontmatter here\n"), /missing frontmatter/);
  assert.ok(SkillError);
});

test("loadSkills: reads a skills dir, reports broken files without failing the batch", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "skills-"));
  await mkdir(path.join(dir, "exam-prep"), { recursive: true });
  await writeFile(path.join(dir, "exam-prep", "SKILL.md"), "---\nname: exam-prep\ndescription: Exam mode\n---\nDerive.\n");
  await mkdir(path.join(dir, "broken"), { recursive: true });
  await writeFile(path.join(dir, "broken", "SKILL.md"), "no frontmatter");
  const { skills, errors } = await loadSkills(dir);
  assert.equal(skills.length, 1);
  assert.equal(skills[0].name, "exam-prep");
  assert.equal(errors.length, 1);
  assert.match(errors[0], /missing frontmatter/);
  await rm(dir, { recursive: true, force: true });
});

test("skillSection: renders the documented prompt assembly", () => {
  const section = skillSection([
    { id: "a", name: "exam-prep", description: "Exam mode", body: "Weight by past papers.", file: "" }
  ]);
  assert.match(section, /## Teaching skills/);
  assert.match(section, /### exam-prep/);
  assert.match(section, /Weight by past papers\./);
});

test("TeacherEventBus: emit/subscribe/recent + convenience emitters map to sprite states", () => {
  const bus = new TeacherEventBus();
  const seen: string[] = [];
  const off = bus.subscribe((e) => seen.push(e.type));
  bus.greet();
  bus.greet(true);
  bus.speech("here's the thing about clampers");
  bus.point("scene:s3:el:2");
  bus.verdict(true, 0.93);
  bus.verdict(false, 0.4);
  bus.reviewLastWeek();
  off();
  bus.summarize(); // after unsubscribe: history only
  assert.deepEqual(seen, [
    "greet",
    "greet_returning",
    "speech",
    "point",
    "celebrate",
    "encourage",
    "review_last_week"
  ]);
  const recent = bus.recent().map((e) => e.type);
  assert.ok(recent.includes("summarize"), "post-unsub events still recorded");
  assert.ok(recent.includes("speech"));
});

test("createOma: constructs with budgets + offline egress (no key needed for local)", () => {
  const oma = createOma({ maxTurnsPerAgent: 6, maxTokenBudget: 250_000 });
  assert.ok(oma, "instance built");
  assert.equal(typeof (oma as unknown as { createTeam: unknown }).createTeam, "function");
});