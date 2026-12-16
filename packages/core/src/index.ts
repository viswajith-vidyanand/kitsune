/**
 * @kitsune/core â€” boundary-safe shared types.
 *
 * RULES (blueprint "Import Boundary Rule"): this package must NOT re-export
 * @openmaic/generation or any DB code â€” the web app imports from here and the
 * generation barrel is node:fs-backed (webview-unsafe). Engine lives in apps/engine.
 */

export type SceneType = "slide" | "quiz" | "interactive" | "video" | "whiteboard";

export type ExtractionStatus = "queued" | "extracting" | "ready" | "failed";

/** A document row exactly as the engine returns it (storage.documents.list()). */
export interface DocumentRecord {
  id: string;
  originalName: string;
  bytes: number;
  mime: string;
  status: ExtractionStatus;
  needsOcr: number;
  text?: string | null;
  pages?: number | null;
  images?: number | null;
  textChars?: number | null;
  error?: string | null;
  sourceUrl?: string | null;
  createdAt?: string;
}

/** A lesson row as GET /api/lessons returns it (routes.plan.ts handleListLessons). */
export interface LessonSummary {
  id: string;
  title: string;
  description: string;
  sceneCount: number;
  completedScenes: number;
  warnings: number;
  createdAt: string;
  /** ready = built and playable · planned = outline only, never finished building */
  state: "ready" | "planned";
  moduleCount: number;
}

export type ModuleState = "planned" | "preparing" | "ready" | "failed";

/** A queued module in the staggered build manifest (agent/queue.ts ModuleEntry). */
export interface ModuleEntry {
  index: number;
  id: string;
  title: string;
  scenes: number;
  state: ModuleState;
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

/** GET /api/jobs/:id — the running-job snapshot the Now screen polls. */
export interface JobSnapshot {
  jobId: string;
  status: JobStatus;
  step: JobStep;
  message?: string;
  modules: ModuleEntry[];
  modulesReady: number;
  modulesTotal: number;
  scenesGenerated: number;
  totalScenes: number;
  /** ETA for the scenes that are still building — measured from the probe, never guessed. */
  etaSecondsRemaining: number | null;
  tokPerSec: number | null;
  warning?: string | null;
  result?: { lessonId: string; url: string; warning?: string };
  error?: string | null;
  done: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/** A lesson as GET /api/lessons/:id returns it (routes.plan.ts handleGetLesson). */
export interface ProgressRow {
  sceneId: string;
  completed: boolean;
  quizScore: number | null;
  /** the learner's own words on this answer (migration 003) */
  reasoning?: string | null;
  /** 0 = guessing, 1 = unsure, 2 = confident */
  confidence?: number | null;
  /** true/false for quiz scenes; null for scenes that aren't checks */
  correct?: boolean | null;
}

/** A scene the learner answered wrongly — what "to review next time" is made of. */
export interface ReviewSpot {
  lessonId: string;
  lessonTitle: string;
  sceneId: string;
  sceneTitle: string;
  reasoning: string | null;
  confidence: "guessing" | "unsure" | "confident" | null;
}

/* ── the knowledge graph (derived, never stored) ───────────────────────────── */

export type GraphNodeKind = "lesson" | "module" | "scene" | "weak";
export type GraphNodeStrength = "strong" | "weak" | "unvisited";

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  /** parent in the structural tree (a module's lesson, a scene's module) */
  parent: string | null;
  lessonId: string;
  strength: GraphNodeStrength;
  engagements: number;
  /** for weak nodes: their own words */
  reasoning?: string;
  confidence?: "guessing" | "unsure" | "confident";
}

export interface GraphEdge {
  source: string;
  target: string;
  /** structure = the lesson's own tree · carry = the same topic in another classroom */
  kind: "structure" | "carry";
}

export interface KnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  counts: { lessons: number; modules: number; scenes: number; visited: number; weak: number };
}

export interface LessonScene {
  id: string;
  type: string;
  title: string;
  content?: Record<string, unknown>;
  actions?: unknown[];
  spec?: Record<string, unknown>;
}

export interface LessonModule {
  id: string;
  title: string;
  summary?: string;
  scenes?: LessonScene[];
}

export interface LessonDetail {
  id: string;
  title: string;
  description: string;
  dsl: { modules?: LessonModule[]; outline?: unknown; failures?: unknown[] };
  createdAt: string;
  progress: ProgressRow[];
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
  freeRamGb?: number | null;
  cpu: string;
  cores: number;
  freeDiskGb?: number | null;
  platform?: string;
}

export type ModelCompatibility = "optimal" | "hybrid" | "tight" | "too-heavy";

export interface DiscoveredModel {
  id: string;
  name: string;
  source: "kitsune" | "ollama" | "lm-studio" | "local-file" | "running-server";
  path?: string;
  baseUrl?: string;
  sizeGb: number | null;
  compatibility: ModelCompatibility;
  fitLabel: string;
  active: boolean;
}

export interface RecommendedModel {
  id: string;
  name: string;
  filename: string;
  description: string;
  url: string;
  sizeBytes: number;
  sizeGb: number;
  minVramGb: number;
  minRamGb: number;
  recommended: boolean;
  installed: boolean;
  installedPath?: string;
  compatibility: ModelCompatibility;
  fitLabel: string;
  enoughDisk: boolean;
}

export interface ModelDownloadState {
  id: string;
  filename: string;
  state: "idle" | "downloading" | "ready" | "failed" | "cancelled";
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  speedMBps: number | null;
  etaSeconds: number | null;
  destPath?: string;
  error?: string;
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