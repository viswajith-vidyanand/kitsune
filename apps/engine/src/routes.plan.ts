/** Plan + outline routes (Step 6): POST /api/plan, GET /api/outlines/:id. */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { EngineConfig } from "./config.js";
import type { EngineStorage } from "./storage.js";
import { loadSkills } from "./skills.js";
import { researchTopic } from "./agent/researcher.js";
import { planOutline, moduleManifest, type Outline, type PlanDepth } from "./agent/pipeline.js";
import { cachedProbe } from "./model/probe.js";
import { initModules } from "./agent/queue.js";
import { collectReviewSpots, weakSpotsPrompt } from "./agent/review.js";
import { buildGraph } from "./agent/graph.js";

function json(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

import { readBody } from "./routes.js";

export interface PlanContext {
  cfg: EngineConfig;
  storage: EngineStorage;
}

export async function handlePlan(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: PlanContext
): Promise<void> {
  const body = JSON.parse(await readBody(req)) as {
    requirement: string;
    documentIds?: string[];
    jobId?: string;
    mode?: "planner" | "team";
    depth?: PlanDepth;
  };
  if (!body.requirement?.trim()) {
    json(res, 400, { success: false, error: "requirement is required" });
    return;
  }

  // gather the documents' text from storage (owner check: same engine, same DB)
  const docs = (ctx.storage.documents.list() as { id: string; originalName: string; needsOcr: number; error: string | null }[])
    .filter((d) => (body.documentIds?.length ? body.documentIds.includes(d.id) : true))
    .filter((d) => !d.error);

  // documents store text in the engine's extraction cache; re-ingesting is
  // avoided by reading the text we kept on the document record
  const withText: { name: string; text: string }[] = [];
  for (const d of docs) {
    const row = ctx.storage.documents.get(d.id) as { text?: string; originalName?: string } | undefined;
    withText.push({ name: d.originalName, text: (row?.text ?? "").slice(0, 6000) });
  }

  // no materials + topic mode → research the web first (zero-cost, fail-soft)
  if (withText.length === 0 && body.mode === "planner" && body.requirement) {
    const instances = (process.env.LEARNSMITH_SEARCH_INSTANCES ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (instances.length > 0) {
      const brief = await researchTopic(body.requirement, { instances, limit: 2 }).catch(() => null);
      if (brief && brief.text) withText.push({ name: `Web research: ${brief.query}`, text: brief.text });
    }
  }

  const { skills } = await loadSkills();
  // the teacher remembers what got wrong last time and weaves it into this plan
  const spots = collectReviewSpots(ctx.storage);
  const weak = weakSpotsPrompt(spots);
  const result = await planOutline({
    requirement: body.requirement,
    docs: withText,
    skills,
    mode: body.mode,
    depth: body.depth,
    cfg: ctx.cfg,
    ...(weak ? { weakSpots: weak } : {})
  });

  const probe = await cachedProbe(ctx.cfg);
  const tokPerSec = probe?.tokPerSec ?? 0;
  const outline: Outline = result.outline;

  // persist the outline + open a job with the staggered module queue
  const outlineId = `out_${Date.now().toString(36)}`;
  const jobId = body.jobId ?? `run_${outlineId.slice(4)}`;
  ctx.storage.lessons.add({ id: outlineId, title: outline.title, description: outline.description, dsl: { outline } });
  ctx.storage.jobs.add(jobId, "classroom");
  const modules = outline.modules.map((m, i) => ({ index: i, id: m.id, title: m.title, scenes: m.scenes.length }));
  const queued = initModules(ctx.storage, jobId, modules);

  json(res, 201, {
    success: true,
    outlineId,
    jobId,
    source: result.source,
    outline,
    modules: queued,
    manifest: moduleManifest(outline, tokPerSec),
    eta: tokPerSec ? { totalSeconds: moduleManifest(outline, tokPerSec).reduce((n, m) => n + m.etaSeconds, 0), tokPerSec } : null
  });
}

export async function handleGetOutline(res: ServerResponse, ctx: PlanContext, outlineId: string): Promise<void> {
  const row = ctx.storage.lessons.get(outlineId) as { dsl?: { outline?: Outline } } | undefined;
  if (!row?.dsl?.outline) {
    json(res, 404, { success: false, error: "outline not found" });
    return;
  }
  json(res, 200, { success: true, outlineId, outline: row.dsl.outline });
}

/** What the learner got wrong, for the recap's "to review next time" and the planner. */
export async function handleReview(res: ServerResponse, ctx: PlanContext): Promise<void> {
  const spots = collectReviewSpots(ctx.storage);
  json(res, 200, { success: true, spots, count: spots.length });
}

/** The knowledge graph — derived on every read from lessons + answer evidence. */
export async function handleGraph(res: ServerResponse, ctx: PlanContext): Promise<void> {
  const graph = buildGraph(ctx.storage);
  json(res, 200, { success: true, graph });
}

/** Every classroom, including ones whose outline is stored but whose build never
 *  finished — the Library surfaces those as recoverable instead of hiding them. */
export async function handleListLessons(res: ServerResponse, ctx: PlanContext): Promise<void> {
  const rows = ctx.storage.lessons.list() as { id: string; title: string; description: string; createdAt: string }[];
  const lessons = rows
    .map((r) => {
      const full = ctx.storage.lessons.get(r.id) as
        | { dsl?: { modules?: { scenes: unknown[] }[]; failures?: unknown[]; outline?: { modules?: unknown[] }; buildStarted?: boolean } }
        | undefined;
      const modules = full?.dsl?.modules ?? [];
      const scenes = modules.reduce((n, m) => n + (m.scenes?.length ?? 0), 0);
      const outlineModules = full?.dsl?.outline?.modules?.length ?? 0;
      const built = scenes > 0;
      // a record with no built scenes but a stored outline is a build that was
      // interrupted (engine restart, crash) — recoverable, so show it. Once a
      // resume has been kicked off it is buildStarted and the real classroom
      // will appear on its own, so drop the ghost.
      const recoverable = !built && outlineModules > 0 && !full?.dsl?.buildStarted;
      if (!built && !recoverable) return null;
      const progress = ctx.storage.progress.get(r.id) as { completed: number }[];
      return {
        id: r.id,
        title: r.title,
        description: r.description,
        sceneCount: scenes,
        completedScenes: progress.filter((p) => p.completed).length,
        warnings: (full?.dsl?.failures ?? []).length,
        createdAt: r.createdAt,
        state: built ? ("ready" as const) : ("planned" as const),
        moduleCount: built ? modules.length : outlineModules
      };
    })
    .filter((l): l is NonNullable<typeof l> => l !== null);
  json(res, 200, { success: true, lessons });
}

export async function handleGetLesson(res: ServerResponse, ctx: PlanContext, lessonId: string): Promise<void> {
  const row = ctx.storage.lessons.get(lessonId) as
    | { id: string; title: string; description: string; dsl: { modules?: unknown[]; outline?: unknown }; createdAt: string }
    | undefined;
  if (!row || !row.id.startsWith("les_")) {
    json(res, 404, { success: false, error: "lesson not found" });
    return;
  }
  const progress = ctx.storage.progress.get(lessonId) as { sceneId: string; completed: number; quizScore: number | null }[];
  json(res, 200, {
    success: true,
    lesson: {
      id: row.id,
      title: row.title,
      description: row.description,
      dsl: row.dsl,
      createdAt: row.createdAt,
      progress: progress.map((p) => ({ sceneId: p.sceneId, completed: Boolean(p.completed), quizScore: p.quizScore }))
    }
  });
}
