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
import { createLogger } from "./log.js";

const execFileAsync = promisify(execFile);
const log = createLogger("engine");

function json(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString("utf8");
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

export function createEngine(cfg: EngineConfig) {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${cfg.port}`);
    try {
      if (url.pathname === "/health") {
        json(res, 200, { success: true, status: "ok", version: "0.1.0", step: 2 });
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

export { readBody };