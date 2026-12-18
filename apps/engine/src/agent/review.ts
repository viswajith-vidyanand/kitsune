/**
 * Review derivation — the teacher's memory of what this learner got wrong
 * (docs/teaching-methodology.md §5: repair the weak spot, never build on it).
 *
 * Reads the answer evidence written by the app (migration 003): for every
 * scene where the learner answered wrongly, produce a review spot naming the
 * lesson, the scene, what they believed (their own words) and how sure they
 * were. Confidence matters: a wrong answer given confidently is a
 * misconception to repair first; a wrong guess is just a gap.
 */
import type { EngineStorage } from "../storage.js";
import type { ReviewSpot } from "@kitsune/core";

const CONFIDENCE_LABEL = ["guessing", "unsure", "confident"] as const;

export function collectReviewSpots(storage: EngineStorage): ReviewSpot[] {
  const progress = (storage.progress.all() ?? []) as {
    lessonId: string;
    sceneId: string;
    completed: number;
    reasoning: string | null;
    confidence: number | null;
    correct: number | null;
  }[];

  const wrong = progress.filter((p) => p.correct === 0);
  if (wrong.length === 0) return [];

  // name the topic from the lesson + scene titles (scene titles ARE the topic here)
  const titleById = new Map<string, string>();
  // scene ids are NOT namespaced by lesson (planner-generated), so the title
  // lookup key carries the lesson too — otherwise the wrong classroom's title
  // is used whenever two classrooms share a scene id
  const scenesById = new Map<string, string>();
  for (const lesson of storage.lessons.list() as { id: string; title: string }[]) {
    titleById.set(lesson.id, lesson.title);
    const full = storage.lessons.get(lesson.id) as { dsl?: { modules?: { scenes?: { id: string; title: string }[] }[] } } | undefined;
    for (const m of full?.dsl?.modules ?? []) {
      for (const s of m.scenes ?? []) scenesById.set(`${lesson.id}:${s.id}`, s.title);
    }
  }

  // dedupe per (lesson, scene), keeping the most recent evidence (rows carry the
  // last write). Keying by sceneId alone meant one classroom's wrong answer
  // silently dropped another classroom's spot with the same scene id.
  const byScene = new Map<string, (typeof wrong)[number]>();
  for (const w of wrong) byScene.set(`${w.lessonId}:${w.sceneId}`, w);

  return [...byScene.values()]
    .map((w) => ({
      lessonId: w.lessonId,
      lessonTitle: titleById.get(w.lessonId) ?? "a past classroom",
      sceneId: w.sceneId,
      // A scene whose lesson is gone (deleted, or planned-but-never-built) has
      // no title to resolve. Showing the raw id ("browser-test") as a topic on
      // the knowledge map reads like a bug — humanise it instead.
      sceneTitle:
        scenesById.get(`${w.lessonId}:${w.sceneId}`) ??
        (/\s/.test(w.sceneId) ? w.sceneId : w.sceneId.replace(/[-_]+/g, " ")),
      reasoning: w.reasoning ?? null,
      confidence: w.confidence == null ? null : CONFIDENCE_LABEL[w.confidence] ?? null
    }))
    // a confident wrong answer is a misconception — repair those first
    .sort((a, b) => (b.confidence === "confident" ? 1 : 0) - (a.confidence === "confident" ? 1 : 0));
}

/**
 * The planner-facing form: one paragraph the teacher reads before writing the
 * next outline, so weak spots are woven in instead of repeated blindly.
 */
export function weakSpotsPrompt(spots: ReviewSpot[]): string {
  if (spots.length === 0) return "";
  const lines = spots.slice(0, 8).map((s) => {
    const why = s.reasoning ? `they believed: "${s.reasoning.slice(0, 160)}"` : "no reasoning given";
    return `- ${s.sceneTitle} (${s.lessonTitle}) — ${s.confidence ?? "unknown confidence"}, ${why}`;
  });
  return [
    "The learner previously got these wrong — weave them into the plan as repair points,",
    "not as fresh topics:",
    ...lines
  ].join("\n");
}