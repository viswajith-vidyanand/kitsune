/**
 * Flashcard routes (learnharness flashcards-vision, ported shape):
 *   GET  /api/flashcards          — the library (grouped by topic)
 *   GET  /api/flashcards/due      — the cues due now, ready to review
 *   POST /api/flashcards/grade    — one rating (again|hard|good|easy) → new schedule
 *   POST /api/flashcards/seed     — make cards from a classroom's own questions
 *
 * Seeding needs NO model call: a quiz scene's question+answer IS a cue
 * ("would you bring this to mind without being asked?"), which matches their
 * "no model call at every answer" constraint and keeps the app offline.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { EngineStorage } from "./storage.js";
import type { Grade } from "./agent/scheduler.js";
import { newCardState, schedule } from "./agent/scheduler.js";
import { readBody } from "./routes.js";

export interface FlashcardsContext {
  storage: EngineStorage;
}

function json(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

/** Extract seedable cues from a built lesson: quiz questions become cards. */
export function cuesFromLesson(lesson: {
  dsl?: { modules?: { scenes?: { id: string; type: string; title: string; content?: Record<string, unknown> }[] }[] };
}): { topic: string; question: string; answer: string; sceneId: string }[] {
  const out: { topic: string; question: string; answer: string; sceneId: string }[] = [];
  for (const m of lesson.dsl?.modules ?? []) {
    for (const s of m.scenes ?? []) {
      if (s.type !== "quiz") continue;
      const questions = (s.content as { questions?: { question: string; answer?: unknown; options?: unknown[] }[] } | undefined)?.questions ?? [];
      for (const q of questions) {
        const answer =
          typeof q.answer === "string"
            ? q.answer
            : Array.isArray(q.answer)
              ? q.answer.join(", ")
              : String(q.answer ?? "(see the lesson)");
        out.push({ topic: s.title, question: q.question, answer, sceneId: s.id });
      }
    }
  }
  return out;
}

export async function handleFlashcards(res: ServerResponse, ctx: FlashcardsContext): Promise<void> {
  const cards = ctx.storage.flashcards.list();
  const counts = ctx.storage.flashcards.count();
  json(res, 200, { success: true, cards, total: counts.total, due: counts.due });
}

export async function handleFlashcardsDue(res: ServerResponse, ctx: FlashcardsContext): Promise<void> {
  const cards = ctx.storage.flashcards.due(20);
  json(res, 200, { success: true, cards, count: cards.length });
}

export async function handleSeed(res: ServerResponse, req: IncomingMessage, ctx: FlashcardsContext): Promise<void> {
  const body = JSON.parse(await readBody(req)) as { lessonId?: string };
  if (!body.lessonId) {
    json(res, 400, { success: false, error: "lessonId is required" });
    return;
  }
  const lesson = ctx.storage.lessons.get(body.lessonId) as
    | { dsl?: { modules?: { scenes?: unknown[] }[] } }
    | undefined;
  if (!lesson) {
    json(res, 404, { success: false, error: "lesson not found" });
    return;
  }
  const cues = cuesFromLesson(lesson as Parameters<typeof cuesFromLesson>[0]);
  if (cues.length === 0) {
    json(res, 200, { success: true, added: 0, message: "no quiz questions in this classroom yet — build it first" });
    return;
  }
  ctx.storage.flashcards.add(
    cues.map((c, i) => ({
      id: `fc_${body.lessonId}_${i}_${c.sceneId}`,
      lessonId: body.lessonId,
      sceneId: c.sceneId,
      topic: c.topic,
      question: c.question,
      answer: c.answer
    }))
  );
  const counts = ctx.storage.flashcards.count();
  json(res, 201, { success: true, added: cues.length, total: counts.total, due: counts.due });
}

export async function handleGrade(res: ServerResponse, req: IncomingMessage, ctx: FlashcardsContext): Promise<void> {
  const body = JSON.parse(await readBody(req)) as { id?: string; grade?: Grade };
  if (!body.id || !body.grade) {
    json(res, 400, { success: false, error: "id and grade are required" });
    return;
  }
  const card = (ctx.storage.flashcards.list() as Record<string, unknown>[]).find((c) => c.id === body.id) as
    | { state: string; interval: number; ease: number; reps: number; lapses: number }
    | undefined;
  if (!card) {
    json(res, 404, { success: false, error: "card not found" });
    return;
  }
  const current = {
    state: (card.state === "learning" || card.state === "review" ? card.state : "new") as "new" | "learning" | "review",
    interval: Number(card.interval) || 0,
    ease: Number(card.ease) || newCardState().ease,
    reps: Number(card.reps) || 0,
    lapses: Number(card.lapses) || 0,
    lastGrade: null
  };
  const { next, dueInDays } = schedule(current, body.grade);
  const dueAt = new Date(Date.now() + dueInDays * 86_400_000).toISOString();
  ctx.storage.flashcards.grade(body.id, {
    state: next.state,
    dueAt,
    interval: next.interval,
    ease: next.ease,
    reps: next.reps,
    lapses: next.lapses,
    lastGrade: next.lastGrade
  });
  const counts = ctx.storage.flashcards.count();
  json(res, 200, {
    success: true,
    card: { id: body.id, state: next.state, dueAt, intervalDays: next.interval },
    dueRemaining: counts.due
  });
}