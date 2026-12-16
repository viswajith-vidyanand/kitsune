/**
 * Engine API client â€” every route the UI needs, typed. In the Tauri app the
 * dev proxy serves /engine â†’ 127.0.0.1:8781; in the browser the same client
 * works against LEARNSMITH_ENGINE_URL directly (BUILD.md Â§6 dev loop).
 */
import type {
  DiscoveredModel,
  DocumentRecord,
  JobSnapshot,
  KnowledgeGraph,
  LessonDetail,
  LessonSummary,
  ModelDownloadState,
  ModelProbe,
  RecommendedModel,
  ReviewSpot,
  SettingHint,
  SystemInfo,
  TeacherEvent
} from "@kitsune/core";

export const ENGINE_BASE = import.meta.env.VITE_ENGINE_URL ?? "/engine";

/** A spaced-review card. State and schedule belong to the topic, not the cue. */
export interface Flashcard {
  id: string;
  lessonId: string | null;
  sceneId: string | null;
  topic: string;
  question: string;
  answer: string;
  state: "new" | "learning" | "review";
  dueAt: string;
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  lastGrade: string | null;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${ENGINE_BASE}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) }
  });
  const body = (await res.json()) as T & { error?: string };
  if (!res.ok && res.status !== 422) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

export interface Health { success: boolean; status: string; version: string; step: number }
export interface Format { id: string; label: string; extensions: string[] }
export interface Provider { id: string; name: string; baseUrl: string; hasKey: boolean; models: string[] }
export interface Registry {
  providers: Provider[];
  slots: { chat?: string; embeddings?: string };
  activeModel?: string;
  activeLocalModelPath?: string;
  contextLen?: number;
}
export interface Config {
  modelBaseUrl: string;
  modelName: string;
  contextLen: number;
  activeProviderId?: string;
  registry: Registry;
}
export interface Skill { id: string; name: string; description: string }
export interface PlanManifestEntry { index: number; id: string; title: string; summary: string; scenes: number; etaSeconds: number }

export interface PlanResponse {
  outlineId: string;
  jobId: string;
  source: "planner" | "team" | "repair-fallback";
  outline: { title: string; description: string; modules: { id: string; title: string; summary: string; scenes: unknown[] }[] };
  modules: { index: number; id: string; title: string; scenes: number; state: string }[];
  manifest: PlanManifestEntry[];
  eta: { totalSeconds: number; tokPerSec: number } | null;
}

export const engine = {
  health: () => req<Health>("/health"),
  config: () => req<Config>("/api/config"),
  systemInfo: () => req<SystemInfo>("/api/system/info"),
  probe: () => req<ModelProbe & { eta8b16k?: string }>("/api/model/probe", { method: "POST" }),
  cachedProbe: () => req<{ cached: ModelProbe | null; tokensPerScene: number }>("/api/model/probe"),
  formats: () => req<{ formats: Format[] }>("/api/formats").then((r) => r.formats),
  skills: () => req<{ skills: Skill[]; errors: string[] }>("/api/skills"),
  providers: () => req<Registry>("/api/providers", { method: "POST", body: "{}" }).catch(() => engine.config().then((c) => c.registry)),
  saveProvider: (body: {
    id: string;
    name: string;
    baseUrl: string;
    apiKey?: string;
    models: string[];
    activate?: boolean;
    contextLen?: number;
  }) =>
    req<{ ok: boolean; registry: Registry; activeModel?: string; modelBaseUrl?: string }>("/api/providers", {
      method: "POST",
      body: JSON.stringify(body)
    }),
  testProvider: (body: { baseUrl: string; apiKey?: string; model: string }) =>
    req<{ ok: boolean; latencyMs: number; error?: string }>("/api/providers/test", {
      method: "POST",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000)
    }),
  discoverModels: () =>
    req<{ system: SystemInfo; models: DiscoveredModel[]; activeProviderId: string; activeModel: string }>(
      "/api/models/discover"
    ),
  modelCatalog: () =>
    req<{ system: SystemInfo; catalog: RecommendedModel[]; download: ModelDownloadState; modelsDir: string }>(
      "/api/models/catalog"
    ),
  startModelDownload: (modelId: string, contextLen?: number) =>
    req<ModelDownloadState>("/api/models/download", {
      method: "POST",
      body: JSON.stringify({ modelId, contextLen })
    }),
  downloadStatus: () => req<ModelDownloadState>("/api/models/download"),
  cancelModelDownload: () => req<ModelDownloadState>("/api/models/download", { method: "DELETE" }),
  selectModel: (body: {
    source: "kitsune" | "ollama" | "lm-studio" | "local-file" | "provider";
    modelName: string;
    path?: string;
    providerId?: string;
    contextLen?: number;
  }) =>
    req<{ ok: boolean; activeModel: string; modelBaseUrl: string; runtime?: { started: boolean; message: string } }>(
      "/api/models/select",
      { method: "POST", body: JSON.stringify(body) }
    ),

  documents: () => req<{ documents: DocumentRecord[] }>("/api/documents").then((r) => r.documents),
  uploadDocument: (filename: string, mime: string, bytesBase64: string, sourceUrl?: string) =>
    req<DocumentRecord>("/api/documents", {
      method: "POST",
      body: JSON.stringify({ filename, mime, bytesBase64, sourceUrl })
    }),
  deleteDocument: (id: string) => req<{ deleted: boolean }>(`/api/documents/${id}`, { method: "DELETE" }),
  ingestLink: (url: string) => req<DocumentRecord>("/api/ingest/link", { method: "POST", body: JSON.stringify({ url }) }),

  plan: (requirement: string, documentIds: string[], depth: "quick" | "standard" | "deep" = "standard") =>
    req<PlanResponse>("/api/plan", {
      method: "POST",
      body: JSON.stringify({ requirement, documentIds, mode: "planner", depth }),
      signal: AbortSignal.timeout(15 * 60 * 1000)
    }),
  generate: (plan: { outlineId: string; outline: PlanResponse["outline"] }) =>
    req<{ jobId: string; pollUrl: string; modules: { index: number; id: string; title: string; scenes: number; state: string }[] }>(
      "/api/generate",
      { method: "POST", body: JSON.stringify(plan), signal: AbortSignal.timeout(60_000) }
    ),
  job: (jobId: string) => req<JobSnapshot>(`/api/jobs/${jobId}`),

  lessons: () => req<{ lessons: LessonSummary[] }>("/api/lessons").then((r) => r.lessons),
  /** the stored outline behind a classroom that was planned but never finished building */
  outline: (outlineId: string) => req<{ outlineId: string; outline: PlanResponse["outline"] }>(`/api/outlines/${outlineId}`),
  /** what the learner got wrong, across every classroom — the recap + planner read it */
  review: () => req<{ spots: ReviewSpot[]; count: number }>("/api/review"),

  /** Record answer evidence. The engine is the single writer in both modes
   *  (installed app + dev browser); the Tauri bridge is the native fallback. */
  setProgress: (
    lessonId: string,
    sceneId: string,
    completed: boolean,
    score?: number | null,
    evidence?: { reasoning?: string | null; confidence?: number | null; correct?: boolean | null }
  ) =>
    req<{ success: boolean }>("/api/progress", {
      method: "POST",
      body: JSON.stringify({ lessonId, sceneId, completed, score: score ?? null, evidence: evidence ?? null })
    }),
  /** the knowledge graph — derived on every read (never stored) */
  graph: () => req<{ graph: KnowledgeGraph }>("/api/graph"),

  flashcards: () => req<{ cards: Flashcard[]; total: number; due: number }>("/api/flashcards"),
  dueCards: () => req<{ cards: Flashcard[]; count: number }>("/api/flashcards/due"),
  seedCards: (lessonId: string) =>
    req<{ added: number; total: number; due: number }>("/api/flashcards/seed", {
      method: "POST",
      body: JSON.stringify({ lessonId }),
      signal: AbortSignal.timeout(120_000)
    }),
  gradeCard: (id: string, grade: "again" | "hard" | "good" | "easy") =>
    req<{ card: { id: string; state: string; dueAt: string; intervalDays: number }; dueRemaining: number }>(
      "/api/flashcards/grade",
      { method: "POST", body: JSON.stringify({ id, grade }) }
    ),
  lesson: (lessonId: string) => req<{ lesson: LessonDetail }>(`/api/lessons/${lessonId}`).then((r) => r.lesson),

  /** Grounded tutor answer — BM25 retrieval over the ingested documents with citations. */
  tutorChat: (question: string, documentIds?: string[]) =>
    req<{ answer: string; citations: { documentId: string; chunkId: string; snippet: string }[]; mode: string }>(
      "/api/tutor/chat",
      { method: "POST", body: JSON.stringify({ question, documentIds }), signal: AbortSignal.timeout(60_000) }
    )
};

/** Teacher event stream (SSE) â€” your TeacherSprite's data source. */
export function teacherEvents(onEvent: (e: TeacherEvent) => void): () => void {
  const es = new EventSource(`${ENGINE_BASE}/api/teacher/events`);
  es.onmessage = (m) => {
    try {
      const parsed = JSON.parse(m.data) as TeacherEvent & { recent?: TeacherEvent[] };
      if (parsed.recent) for (const r of parsed.recent) onEvent(r);
      else onEvent(parsed);
    } catch {
      /* keepalive */
    }
  };
  return () => es.close();
}

export const settingHints: SettingHint[] = []; // hints live in content/hints.ts (owner copy)