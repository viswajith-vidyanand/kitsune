/** Generation routes (Step 7): POST /api/generate, GET /api/jobs/:id. */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { EngineConfig } from "./config.js";
import type { EngineStorage } from "./storage.js";
import type { GenerationRunner, GenerateRequest } from "./agent/runner.js";
import { initModules } from "./agent/queue.js";
import { readModules } from "./agent/queue.js";
import { cachedProbe, TOKENS_PER_SCENE } from "./model/probe.js";

function json(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

import { readBody } from "./routes.js";

export interface GenerateContext {
  cfg: EngineConfig;
  storage: EngineStorage;
  runner: GenerationRunner;
}

export async function handleGenerate(req: IncomingMessage, res: ServerResponse, ctx: GenerateContext): Promise<void> {
  const body = JSON.parse(await readBody(req)) as {
    outlineId: string;
    outline: GenerateRequest["outline"];
    jobId?: string;
  };
  if (!body.outline?.modules?.length) {
    json(res, 400, { success: false, error: "outline with modules is required" });
    return;
  }
  // same derivation as routes.plan.ts (slice(4), not slice(4,12)): the truncation
  // used to diverge once Date.now().toString(36) hit 8 chars, so a retry opened
  // a different job/lesson than the plan's and orphaned the crashed one.
  const jobId = body.jobId ?? `run_${body.outlineId.slice(4)}`;

  // A double-click or a retry while a build is in flight used to re-init the
  // manifest, which made the loop rebuild already-finished modules (~3 min each)
  // and re-persist the lesson mid-flight. Answer with the live job instead.
  const liveJob = ctx.storage.jobs.get(jobId) as
    | { state: string; progress_json: string; created_at: string; updated_at: string }
    | undefined;
  const isRunning = liveJob && (liveJob.state === "queued" || liveJob.state === "running")
    && readModules(liveJob).some((m) => m.state !== "planned");
  if (isRunning) {
    json(res, 202, {
      success: true,
      jobId,
      pollUrl: `/api/jobs/${jobId}`,
      status: "running",
      modules: readModules(liveJob!),
      message: "Already building — resuming the live progress"
    });
    return;
  }

  ctx.storage.jobs.add(jobId, "classroom");
  // Do NOT re-init a job that already has a module manifest: initModules resets
  // every module to planned, which destroyed the surviving modules of a build
  // that was interrupted partway (the runner's own guard was being defeated).
  const hasManifest = liveJob ? readModules(liveJob).length > 0 : false;
  const queued = hasManifest
    ? readModules(liveJob!)
    : initModules(
        ctx.storage,
        jobId,
        body.outline.modules.map((m, i) => ({ index: i, id: m.id, title: m.title, scenes: m.scenes.length }))
      );
  ctx.runner.start(jobId, { outlineId: body.outlineId, outline: body.outline });

  // Mark the stored outline as consumed only AFTER the job is really running:
  // marking first meant a throw anywhere in between left the record flagged
  // buildStarted with no job — the classroom became invisible in the Library
  // forever, because `recoverable` requires that flag to be absent.
  const stored = ctx.storage.lessons.get(body.outlineId) as
    | { id: string; title: string; description: string; dsl?: { outline?: unknown; modules?: unknown } }
    | undefined;
  if (stored && stored.dsl?.outline && !stored.dsl.modules) {
    ctx.storage.lessons.add({
      id: stored.id,
      title: stored.title,
      description: stored.description ?? "",
      dsl: { outline: stored.dsl.outline, buildStarted: true }
    });
  }

  json(res, 202, {
    success: true,
    jobId,
    pollUrl: `/api/jobs/${jobId}`,
    status: "running",
    modules: queued,
    message: "Building module 1 now — the rest follow while you learn"
  });
}

export async function handleGetJob(res: ServerResponse, ctx: GenerateContext, jobId: string): Promise<void> {
  const job = ctx.storage.jobs.get(jobId) as {
    state: string;
    progress_json: string;
    result_json: string | null;
    error: string | null;
    created_at: string;
    updated_at: string;
  } | undefined;
  if (!job) {
    json(res, 404, { success: false, error: "job not found" });
    return;
  }
  // tolerant parse — the Rust core writes this file too
  const parse = (raw: string | null): Record<string, unknown> => {
    if (!raw) return {};
    try {
      return (JSON.parse(raw) ?? {}) as Record<string, unknown>;
    } catch {
      return {};
    }
  };
  const progress = parse(job.progress_json);
  const result = parse(job.result_json);
  const modules = readModules(job);
  const ready = modules.filter((m) => m.state === "ready").length;
  const scenesTotal = modules.reduce((n, m) => n + m.scenes, 0);
  const scenesRemaining = modules
    .filter((m) => m.state !== "ready")
    .reduce((n, m) => n + m.scenes, 0);
  // honest ETA: measured tok/s × the app's tokens-per-scene constant — never a promise
  const probe = await cachedProbe(ctx.cfg);
  const tokPerSec = probe?.tokPerSec ?? null;
  const etaSecondsRemaining =
    tokPerSec && scenesRemaining > 0 ? Math.round((scenesRemaining * TOKENS_PER_SCENE) / tokPerSec) : null;
  // The warning the teacher speaks must also be durable. The loop writes it into
  // progress, but the very next transition REPLACED the whole progress object and
  // dropped it — so the record always said warning: null while scenes had failed.
  // Read it from both places.
  const warning = progress.warning ?? result.warning ?? null;
  json(res, 200, {
    success: true,
    jobId,
    status: job.state === "succeeded" ? "succeeded" : job.state === "failed" ? "failed" : "running",
    step: ready === 0 ? "module:preparing" : ready === modules.length ? "completed" : "generating",
    message: ready === 0 ? "Building module 1 — class begins shortly" : `${ready}/${modules.length} modules ready`,
    modules,
    modulesReady: ready,
    modulesTotal: modules.length,
    scenesGenerated: modules.filter((m) => m.state === "ready").reduce((n, m) => n + m.scenes, 0),
    totalScenes: scenesTotal,
    etaSecondsRemaining,
    tokPerSec,
    warning,
    result: Object.keys(result).length > 0 ? result : undefined,
    error: job.error,
    done: job.state === "succeeded" || job.state === "failed",
    createdAt: job.created_at,
    updatedAt: job.updated_at
  });
}
