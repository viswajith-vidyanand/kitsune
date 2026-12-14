/**
 * Tauri bridge — the 12 db_* commands (Step 3). In the browser (dev without
 * Tauri) these are unavailable: the engine routes (engine.ts) cover the same
 * data, so screens prefer engine reads and use these for native-only writes
 * (progress during play) with a graceful browser fallback.
 */
import { invoke } from "@tauri-apps/api/core";

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const call = <T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> => {
  if (!isTauri()) return Promise.reject(new Error("not running inside Tauri"));
  return invoke<T>(cmd, args);
};

/** Evidence the learner leaves on an answer: their own words, how sure they were,
    and whether they were right. Persisted by the Rust core (migration 003). */
export interface AnswerEvidence {
  reasoning?: string | null;
  /** 0 = guessing, 1 = unsure, 2 = confident */
  confidence?: number | null;
  correct?: boolean | null;
}

export const db = {
  health: () => call<{ ok: boolean; migrationsApplied: number }>("db_health"),
  listLessons: () => call<unknown[]>("db_list_lessons"),
  getLesson: (id: string) => call<unknown>("db_get_lesson", { id }),
  listDocuments: () => call<unknown[]>("db_list_documents"),
  getJob: (id: string) => call<unknown>("db_get_job", { id }),
  setProgress: (lessonId: string, sceneId: string, completed: boolean, score?: number | null, evidence?: AnswerEvidence) =>
    call("db_set_progress", { lessonId, sceneId, completed, score: score ?? null, evidence: evidence ?? null })
};

export const inTauri = isTauri;