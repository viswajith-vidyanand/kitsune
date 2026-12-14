/**
 * Engine sidecar routes — Step 2 surface: health, config, system info, probe.
 * Later steps add documents (3–4), outline/scenes/jobs (6–7), tutor (11).
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { hostname, cpus, totalmem } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { EngineConfig, Provider } from "./config.js";
import { loadProviders, publicRegistry, saveProviders } from "./config.js";
import { cachedProbe, measureThroughput, formatEta, estimateLessonEtaSeconds, TOKENS_PER_SCENE } from "./model/probe.js";
import { ingestFile, supportedFormats } from "./ingest/registry.js";
import { failed } from "./ingest/types.js";
import { ingestMediaUrl, isMediaUrl } from "./ingest/media.js";
import { ingestWebPage } from "./ingest/web.js";
import { openDb, type EngineStorage } from "./storage.js";
import { loadSkills } from "./skills.js";
import { TeacherEventBus } from "./teacher/events.js";
import { handlePlan, handleGetOutline, handleListLessons, handleGetLesson, handleReview, handleGraph, type PlanContext } from "./routes.plan.js";
import { handleFlashcards, handleFlashcardsDue, handleSeed, handleGrade } from "./routes.flashcards.js";
import { retrieveBm25, chunkText, type Chunk, type TutorAnswer, type Citation } from "./routes/tutor.js";
import { handleGenerate, handleGetJob, type GenerateContext } from "./routes.generate.js";
import { GenerationRunner } from "./agent/runner.js";
import { createLogger } from "./log.js";

const execFileAsync = promisify(execFile);
const log = createLogger("engine");

function json(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

/** Read a JSON request body. Tolerates a UTF-8 BOM (some CLI writers add one). */
export async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString("utf8").replace(/^\uFEFF/, "");
}

async function systemInfo() {
  let gpu = "unknown";
  let vramGb: number | null = null;
  try {
    const { stdout } = await execFileAsync("nvidia-smi", [
      "--query-gpu=name,memory.total",
      "--format=csv,noheader,nounits"
    ]);
    const [name, mem] = stdout.trim().split(",");
    gpu = name?.trim() ?? "unknown";
    vramGb = mem ? Math.round((Number(mem) / 1024) * 10) / 10 : null;
  } catch {
    /* no NVIDIA GPU or driver — CPU-only machine */
  }
  return {
    gpu,
    vramGb,
    ramGb: Math.round((totalmem() / 1024 ** 3) * 10) / 10,
    cpu: cpus()[0]?.model ?? hostname(),
    cores: cpus().length
  };
}

export function createEngine(
  cfg: EngineConfig,
  storage: EngineStorage = openDb(),
  bus = new TeacherEventBus(),
  runner?: GenerationRunner
) {
  const generateCtx = (): GenerateContext => ({ cfg, storage, runner: runner! });
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${cfg.port}`);
    try {
      if (url.pathname === "/health") {
        json(res, 200, { success: true, status: "ok", version: "0.1.0", step: 2 });
        return;
      }
      // ── documents (Step 4) ───────────────────────────────────────────────────────
      if (url.pathname === "/api/skills") {
        const { skills, errors } = await loadSkills();
        json(res, 200, { skills: skills.map((s) => ({ id: s.id, name: s.name, description: s.description })), errors });
        return;
      }
      if (url.pathname === "/api/teacher/events") {
        res.writeHead(200, {
          "content-type": "text/event-stream",
          "cache-control": "no-cache",
          connection: "keep-alive"
        });
        res.write(`data: ${JSON.stringify({ type: "ready", recent: bus.recent() })}\n\n`);
        const off = bus.subscribe((e) => res.write(`data: ${JSON.stringify(e)}\n\n`));
        req.on("close", () => {
          off();
          res.end();
        });
        return;
      }
      if (url.pathname === "/api/plan" && req.method === "POST") {
        await handlePlan(req, res, { cfg, storage } as PlanContext);
        return;
      }
      if (url.pathname === "/api/progress" && req.method === "POST") {
        // one writer path for both modes: the installed app and the dev browser
        // both talk to the engine, which owns the shared SQLite file.
        const body = JSON.parse(await readBody(req)) as {
          lessonId: string;
          sceneId: string;
          completed?: boolean;
          score?: number | null;
          evidence?: { reasoning?: string | null; confidence?: number | null; correct?: boolean | null };
        };
        if (!body.lessonId || !body.sceneId) {
          json(res, 400, { success: false, error: "lessonId and sceneId are required" });
          return;
        }
        storage.progress.set(body.lessonId, body.sceneId, body.completed ?? true, body.score ?? null, body.evidence ?? null);
        json(res, 200, { success: true });
        return;
      }
      if (url.pathname === "/api/review" && req.method === "GET") {
        await handleReview(res, { cfg, storage } as PlanContext);
        return;
      }
      if (url.pathname === "/api/graph" && req.method === "GET") {
        await handleGraph(res, { cfg, storage } as PlanContext);
        return;
      }
      // ── flashcards (spaced review) ──────────────────────────────────────────────
      if (url.pathname === "/api/flashcards" && req.method === "GET") {
        await handleFlashcards(res, { storage });
        return;
      }
      if (url.pathname === "/api/flashcards/due" && req.method === "GET") {
        await handleFlashcardsDue(res, { storage });
        return;
      }
      if (url.pathname === "/api/flashcards/seed" && req.method === "POST") {
        await handleSeed(res, req, { storage });
        return;
      }
      if (url.pathname === "/api/flashcards/grade" && req.method === "POST") {
        await handleGrade(res, req, { storage });
        return;
      }
      const outlineMatch = url.pathname.match(/^\/api\/outlines\/([\w-]+)$/);
      if (outlineMatch && req.method === "GET") {
        await handleGetOutline(res, { cfg, storage } as PlanContext, outlineMatch[1]!);
        return;
      }
      if (url.pathname === "/api/lessons" && req.method === "GET") {
        await handleListLessons(res, { cfg, storage } as PlanContext);
        return;
      }
      const lessonMatch = url.pathname.match(/^\/api\/lessons\/([\w-]+)$/);
      if (lessonMatch && req.method === "GET") {
        await handleGetLesson(res, { cfg, storage } as PlanContext, lessonMatch[1]!);
        return;
      }
      if (url.pathname === "/api/generate" && req.method === "POST") {
        if (!runner) {
          json(res, 500, { success: false, error: "generation runner not wired" });
          return;
        }
        await handleGenerate(req, res, generateCtx());
        return;
      }
      const jobMatch = url.pathname.match(/^\/api\/jobs\/([\w-]+)$/);
      if (jobMatch && req.method === "GET") {
        await handleGetJob(res, generateCtx(), jobMatch[1]!);
        return;
      }
      if (url.pathname === "/api/tutor/chat" && req.method === "POST") {
        const body = JSON.parse(await readBody(req)) as { question: string; documentIds?: string[] };
        const docs = (storage.documents.list() as { id: string; originalName: string; needsOcr: number; error: string | null }[]).filter((d) => !d.error);
        const chunks: Chunk[] = [];
        for (const d of docs) {
          const row = storage.documents.get(d.id) as { text?: string } | undefined;
          if (!row?.text) continue;
          for (const c of chunkText(row.text, { documentId: d.id })) {
            chunks.push({ ...c, id: `${d.id}-c${c.seq}` });
          }
        }
        const hits = retrieveBm25(chunks, body.question ?? "", 4);
        const citations: Citation[] = hits.map((h) => ({
          documentId: h.documentId,
          chunkId: h.id,
          snippet: h.text.slice(0, 160)
        }));
        // the answer is the best-matching passage, verbatim from the owner's material.
        // PDF text layers interleave figure labels and math fragments with the
        // prose, so keep only well-formed lines (long, multi-word) — that drops
        // the "vf =β / Feedbac / amplif" debris and keeps the real sentences.
        const cleanLines = (text: string) =>
          text
            .split("\n")
            .map((l) => l.replace(/\s+/g, " ").trim())
            .filter((l) => l.length > 0 && !/^page \d+/i.test(l));
        const wellFormed = (l: string) => l.length >= 25 && l.split(" ").length >= 4;
        const prose = cleanLines(hits[0]?.text ?? "").filter(wellFormed).slice(0, 8).join(" ");
        const best = prose.slice(0, 600);
        const answer: TutorAnswer = {
          answer:
            hits.length === 0
              ? "Nothing in your documents covers that — yet. Add material and ask again."
              : best?.slice(0, 600) || "Your materials touch on this, but the closest passage was too thin to quote — try asking with different words.",
          citations,
          mode: "bm25"
        };
        json(res, 200, { success: true, ...answer });
        return;
      }
      if (url.pathname === "/api/formats") {
        json(res, 200, { formats: supportedFormats() });
        return;
      }
      if (url.pathname === "/api/documents" && req.method === "POST") {
        const body = JSON.parse(await readBody(req)) as {
          filename: string;
          mime: string;
          bytesBase64: string;
          sourceUrl?: string;
        };
        const bytes = Uint8Array.from(Buffer.from(body.bytesBase64, "base64"));
        const result = await ingestFile({
          filename: body.filename,
          mime: body.mime,
          bytes,
          sourceUrl: body.sourceUrl
        });
        storage.documents.add({
          id: result.id,
          originalName: result.originalName,
          bytes: result.bytes,
          mime: result.mime,
          status: result.status,
          needsOcr: result.needsOcr ? 1 : 0,
          text: result.text ?? null,
          pages: result.pages ?? null,
          images: result.images ?? null,
          textChars: result.textChars ?? null,
          error: result.error ?? null,
          sourceUrl: result.sourceUrl ?? null
        });
        json(res, result.status === "failed" ? 422 : 201, result);
        return;
      }
      if (url.pathname === "/api/documents" && req.method === "GET") {
        json(res, 200, { documents: storage.documents.list() });
        return;
      }
      const docMatch = url.pathname.match(/^\/api\/documents\/([\w-]+)$/);
      if (docMatch && req.method === "DELETE") {
        const id = docMatch[1]!;
        storage.documents.delete(id);
        json(res, 200, { materialId: id, deleted: true });
        return;
      }
      if (url.pathname === "/api/ingest/link" && req.method === "POST") {
        const body = JSON.parse(await readBody(req)) as { url: string };
        const result = isMediaUrl(body.url)
          ? await ingestMediaUrl(body.url).catch((e) =>
              failed(body.url, "video/youtube", 0, String(e))
            )
          : await ingestWebPage(body.url);
        storage.documents.add({
          id: result.id,
          originalName: result.originalName,
          bytes: result.bytes ?? 0,
          mime: result.mime,
          status: result.status,
          needsOcr: 0,
          pages: result.pages ?? null,
          images: result.images ?? null,
          textChars: result.textChars ?? null,
          error: result.error ?? null,
          sourceUrl: result.sourceUrl ?? null
        });
        json(res, result.status === "failed" ? 422 : 201, result);
        return;
      }
      if (url.pathname === "/api/config") {
        json(res, 200, {
          modelBaseUrl: cfg.modelBaseUrl,
          modelName: cfg.modelName,
          contextLen: cfg.contextLen,
          registry: publicRegistry(await loadProviders())
        });
        return;
      }
      if (url.pathname === "/api/providers" && req.method === "POST") {
        // D22: user adds any OpenAI-compatible provider; key never leaves this file.
        const body = JSON.parse(await readBody(req)) as Provider;
        const reg = await loadProviders();
        reg.providers = [...reg.providers.filter((p) => p.id !== body.id), body];
        await saveProviders(reg);
        json(res, 200, { ok: true, registry: publicRegistry(reg) });
        return;
      }
      if (url.pathname === "/api/system/info") {
        json(res, 200, await systemInfo());
        return;
      }
      if (url.pathname === "/api/model/probe") {
        if (req.method === "POST") {
          log.info("probe requested");
          const result = await measureThroughput(cfg);
          json(res, 200, { ...result, eta8b16k: formatEta(estimateLessonEtaSeconds({ scenes: 15, tokPerSec: result.tokPerSec })) });
          return;
        }
        json(res, 200, { cached: await cachedProbe(cfg), tokensPerScene: TOKENS_PER_SCENE });
        return;
      }
      json(res, 404, { success: false, error: "not found" });
    } catch (err) {
      json(res, 500, { success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
}