/**
 * @kitsune/core â€” boundary-safe shared types.
 *
 * RULES (blueprint "Import Boundary Rule"): this package must NOT re-export
 * @openmaic/generation or any DB code â€” the web app imports from here and the
 * generation barrel is node:fs-backed (webview-unsafe). Engine lives in apps/engine.
 */

export type SceneType = "slide" | "quiz" | "interactive" | "video" | "whiteboard";

export type ExtractionStatus = "queued" | "extracting" | "ready" | "failed";

export interface DocumentRecord {
  materialId: string;
  originalName: string;
  bytes: number;
  mime: string;
  status: ExtractionStatus;
  needsOcr: boolean;
  pages?: number;
  images?: number;
  textChars?: number;
  error?: string;
  sourceUrl?: string;
  createdAt: string;
}

export interface LessonSummary {
  id: string;
  title: string;
  description: string;
  sceneCount: number;
  modulesDone: number;
  modulesTotal: number;
  quizBest: number | null;
  progress: number;
  createdAt: string;
  lastOpenedAt: string | null;
}

export type JobStatus = "queued" | "running" | "succeeded" | "failed";
export type JobStep =
  | "queued"
  | "planning"
  | "module:preparing"
  | "generating"
  | "grading"
  | "completed"
  | "failed";

export interface JobSnapshot {
  jobId: string;
  status: JobStatus;
  step: JobStep;
  message: string;
  modulesReady: number;
  modulesTotal: number;
  scenesGenerated: number;
  totalScenes: number;
  etaSecondsRemaining: number | null;
  tokPerSec: number | null;
  result?: { lessonId: string; url: string; warning?: string };
  error?: string;
  retryable: boolean;
  done: boolean;
}

/** Â§18 hover-hint: every setting carries a teacher line. */
export interface SettingHint {
  id: string;
  label: string;
  hint: { what: string; why: string; teacher: string };
}

export interface SystemInfo {
  gpu: string;
  vramGb: number | null;
  ramGb: number;
  cpu: string;
  cores: number;
}

export interface ModelProbe {
  model: string;
  contextLen: number;
  tokPerSec: number | null;
  ttftMs: number | null;
  measuredAt: string;
}

export interface TeacherEvent {
  type:
    | "speech"
    | "point"
    | "whiteboard"
    | "spotlight"
    | "effect"
    | "greet"
    | "greet_returning"
    | "ask"
    | "think"
    | "celebrate"
    | "encourage"
    | "hint"
    | "review_last_week"
    | "summarize"
    | "preview_next"
    | "check_in";
  text?: string;
  target?: string;
  confidence?: number;
}