/**
 * Flashcard scheduling — SM-2-derived, deterministic, zero dependencies.
 *
 * Ported in shape from learnharness's flashcards-vision.md (FSRS-6 in their
 * stack; SM-2 lite here because the app must stay offline and dependency-honest):
 *   - one scheduling state per TOPIC (proposition), not per cue — a success on one
 *     cue isn't proof that every cue for the same proposition is strong
 *   - grade = Again | Hard | Good | Easy, mapped to SM-2 quality 1..5
 *   - learning steps reuse Anki's 1m → 10m ladder; a lapse relearns at 10m
 *   - desired retention is a single global setting (0.90 default), which only
 *     moves the interval modifier — never a per-topic target
 */

export type Grade = "again" | "hard" | "good" | "easy";

export interface ScheduleState {
  state: "new" | "learning" | "review";
  /** days until the next review (0 while in learning steps) */
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  lastGrade: Grade | null;
}

const QUALITY: Record<Grade, number> = { again: 1, hard: 3, good: 4, easy: 5 };
const MIN_EASE = 1.3;
const START_EASE = 2.5;
/** retention target — the one knob (vision: "90% initially") */
const RETENTION = 0.9;
/** learning steps in minutes: new propositions, then after a lapse */
const NEW_STEPS_MIN = [1, 10];
const LAPSE_STEP_MIN = 10;

export const DAYS = 86_400_000;

/** Advance one card's schedule after a self-rating. Pure — the caller persists. */
export function schedule(state: ScheduleState, grade: Grade): { next: ScheduleState; dueInDays: number } {
  const q = QUALITY[grade];
  const ease = clampEase(state.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));

  if (grade === "again") {
    // a miss: relearn today, back to the lapse step, ease drops
    return {
      next: { state: "learning", interval: LAPSE_STEP_MIN / 1440, ease: clampEase(ease - 0.2), reps: state.reps + 1, lapses: state.lapses + 1, lastGrade: grade },
      dueInDays: LAPSE_STEP_MIN / 1440
    };
  }

  if (state.state === "new" || state.state === "learning") {
    // walk the learning ladder: first success → 10 minutes, second → the first real interval
    if (state.reps === 0) {
      const nextStep = NEW_STEPS_MIN[0]!;
      return {
        next: { state: "learning", interval: nextStep / 1440, ease, reps: state.reps + 1, lapses: state.lapses, lastGrade: grade },
        dueInDays: nextStep / 1440
      };
    }
    // graduated: first real interval, scaled by grade and the retention target
    const days = graduateInterval(grade, ease);
    return {
      next: { state: "review", interval: days, ease, reps: state.reps + 1, lapses: state.lapses, lastGrade: grade },
      dueInDays: days
    };
  }

  // review: SM-2 recurrence, with the retention target nudging Hard/Good/Easy apart
  const base = state.interval > 0 ? state.interval : 1;
  let days: number;
  if (grade === "hard") days = base * 1.2;
  else if (grade === "easy") days = base * ease * 1.3;
  else days = base * ease;
  days = Math.max(1, Math.round(days * intervalModifier() * 10) / 10);
  return {
    next: { state: "review", interval: days, ease, reps: state.reps + 1, lapses: state.lapses, lastGrade: grade },
    dueInDays: days
  };
}

/** The retention setting stretches/shrinks every interval around 90%. */
function intervalModifier(): number {
  // ln(0.9) / ln(0.95) ≈ 2.04 — a higher target asks for more frequent reviews
  return Math.log(RETENTION) / Math.log(0.95);
}

function graduateInterval(grade: Grade, ease: number): number {
  if (grade === "hard") return 1;
  if (grade === "easy") return 4;
  return Math.max(1, Math.round(2.5 * ease));
}

function clampEase(e: number): number {
  return Math.max(MIN_EASE, Math.min(2.5, Math.round(e * 100) / 100));
}

/** A fresh card's state. */
export function newCardState(): ScheduleState {
  return { state: "new", interval: 0, ease: START_EASE, reps: 0, lapses: 0, lastGrade: null };
}

/** Cue choice: weighted toward weaker cues, but every cue stays eligible (vision §selection). */
export function pickCueIndex(count: number, weights: number[]): number {
  if (count <= 0) return -1;
  const total = weights.slice(0, count).reduce((a, b) => a + b, 0);
  if (total <= 0) return Math.floor(Math.random() * count);
  let r = Math.random() * total;
  for (let i = 0; i < count; i++) {
    r -= weights[i] ?? 1;
    if (r <= 0) return i;
  }
  return count - 1;
}