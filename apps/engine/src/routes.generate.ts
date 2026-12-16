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
  // resuming a stored outline: mark it so it stops showing as an unbuilt
  // classroom while (and after) this build produces the real one
  const stored = ctx.storage.lessons.get(body.outlineId) as
    | { id: string; title: string; description: string; dsl?: { outline?: unknown } }
    | undefined;
  if (stored && stored.dsl?.outline && !(stored.dsl as { modules?: unknown }).modules) {
    ctx.storage.lessons.add({
      id: stored.id,
      title: stored.title,
      description: stored.description ?? "",
      dsl: { outline: stored.dsl.outline, buildStarted: true }
    });
  }
  const jobId = body.jobId ?? `run_${body.outlineId.slice(4, 12)}`;
  ctx.storage.jobs.add(jobId, "classroom");
  const queued = initModules(
    ctx.storage,
    jobId,
    body.outline.modules.map((m, i) => ({ index: i, id: m.id, title: m.title, scenes: m.scenes.length }))
  );
  ctx.runner.start(jobId, { outlineId: body.outlineId, outline: body.outline });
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
    warning: JSON.parse(job.progress_json || "{}").warning ?? null,
    result: job.result_json ? JSON.parse(job.result_json) : undefined,
    error: job.error,
    done: job.state === "succeeded" || job.state === "failed",
    createdAt: job.created_at,
    updatedAt: job.updated_at
  });
}
