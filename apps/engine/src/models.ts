/**
 * Model discovery, hardware-compatibility scoring, HuggingFace GGUF installer,
 * and local llama-server lifecycle management.
 */
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { execFile, spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type {
  DiscoveredModel,
  ModelCompatibility,
  ModelDownloadState,
  RecommendedModel,
  SystemInfo
} from "@kitsune/core";
import { ENGINE_HOME } from "./paths.js";
import type { EngineConfig } from "./config.js";

const execFileAsync = promisify(execFile);

export const MODELS_DIR =
  process.env.KITSUNE_MODELS_DIR ??
  (process.platform === "win32" && process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "dev.kitsune.app", "models")
    : path.join(ENGINE_HOME, "models"));

interface CatalogEntry {
  id: string;
  name: string;
  filename: string;
  description: string;
  url: string;
  sizeBytes: number;
  minVramGb: number;
  minRamGb: number;
}

/** Verified direct HuggingFace GGUF URLs and exact sizes. */
export const MODEL_CATALOG: CatalogEntry[] = [
  {
    id: "qwen3-1.7b-q4_k_m",
    name: "Qwen3 1.7B (Q4_K_M)",
    filename: "qwen3-1.7b-q4_k_m.gguf",
    description: "Ultra-fast compact model for CPU-only laptops or 4 GB+ RAM systems.",
    url: "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf",
    sizeBytes: 1_107_409_472,
    minVramGb: 2,
    minRamGb: 4
  },
  {
    id: "qwen3-4b-q4_k_m",
    name: "Qwen3 4B (Q4_K_M)",
    filename: "qwen3-4b-q4_k_m.gguf",
    description: "Quick local reasoning & slides; runs smoothly on 4 GB VRAM or 8–16 GB RAM.",
    url: "https://huggingface.co/unsloth/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf",
    sizeBytes: 2_497_281_312,
    minVramGb: 4,
    minRamGb: 8
  },
  {
    id: "qwen3-8b-q4_k_m",
    name: "Qwen3 8B (Q4_K_M)",
    filename: "qwen3-8b-q4_k_m.gguf",
    description: "Best balance of derivation quality, JSON reliability, and speed on 6 GB+ GPUs.",
    url: "https://huggingface.co/unsloth/Qwen3-8B-GGUF/resolve/main/Qwen3-8B-Q4_K_M.gguf",
    sizeBytes: 5_027_784_512,
    minVramGb: 6,
    minRamGb: 12
  },
  {
    id: "qwen3-14b-q4_k_m",
    name: "Qwen3 14B (Q4_K_M)",
    filename: "qwen3-14b-q4_k_m.gguf",
    description: "Heavyweight deep reasoning for 10 GB+ VRAM or 24 GB+ RAM workstations.",
    url: "https://huggingface.co/unsloth/Qwen3-14B-GGUF/resolve/main/Qwen3-14B-Q4_K_M.gguf",
    sizeBytes: 9_001_753_984,
    minVramGb: 10,
    minRamGb: 20
  }
];

const toGb = (bytes: number) => Math.round((bytes / 1024 ** 3) * 100) / 100;

export function assessCompatibility(
  sizeGb: number | null,
  sys: SystemInfo
): { compatibility: ModelCompatibility; fitLabel: string } {
  const gb = sizeGb ?? 5.0;
  const vram = sys.vramGb ?? 0;
  const ram = sys.ramGb || 8;
  // KV cache @16K q8 + weights needs ~1.3 GB overhead on top of model size
  if (vram >= gb + 0.8) {
    return { compatibility: "optimal", fitLabel: `Fits GPU (${vram} GB VRAM)` };
  }
  if (vram >= 4 && ram >= gb + 4) {
    return { compatibility: "hybrid", fitLabel: `GPU + RAM split (${vram} GB VRAM · ${ram} GB RAM)` };
  }
  if (ram >= gb + 4.5) {
    return { compatibility: "tight", fitLabel: `CPU RAM mode (${ram} GB RAM · slower)` };
  }
  return {
    compatibility: "too-heavy",
    fitLabel: `Needs ~${Math.ceil(gb + 4)} GB RAM or GPU VRAM`
  };
}

async function scanGgufDir(dir: string, maxDepth = 3): Promise<{ file: string; bytes: number }[]> {
  const results: { file: string; bytes: number }[] = [];
  if (!existsSync(dir)) return results;

  async function walk(cur: string, depth: number) {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = await readdir(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(cur, e.name);
      if (e.isDirectory()) {
        await walk(full, depth + 1);
      } else if (e.isFile() && e.name.toLowerCase().endsWith(".gguf") && !e.name.startsWith("mmproj")) {
        try {
          const st = await stat(full);
          if (st.size > 100 * 1024 * 1024) results.push({ file: full, bytes: st.size });
        } catch {
          /* ignore */
        }
      }
    }
  }
  await walk(dir, 0);
  return results;
}

async function probeOllamaModels(): Promise<{ name: string; bytes: number }[]> {
  try {
    const res = await fetch("http://127.0.0.1:11434/api/tags", { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return [];
    const data = (await res.json()) as { models?: { name: string; size?: number }[] };
    return (data.models ?? [])
      .filter((m) => m.name && !/embed/i.test(m.name))
      .map((m) => ({ name: m.name, bytes: m.size ?? 0 }));
  } catch {
    return [];
  }
}

export async function discoverLocalModels(sys: SystemInfo, cfg: EngineConfig): Promise<DiscoveredModel[]> {
  const home = os.homedir();
  const repoDevModels = path.resolve(ENGINE_HOME, "..", "apps", "desktop", "binaries", "tools", "models");
  const kitsuneDirs = [MODELS_DIR, repoDevModels];
  const lmStudioDirs = [path.join(home, ".lmstudio", "models"), path.join(home, ".cache", "lm-studio", "models")];
  const downloadDirs = [path.join(home, "Downloads")];

  const [kitsuneFiles, lmFiles, dlFiles, ollamaTags] = await Promise.all([
    Promise.all(kitsuneDirs.map((d) => scanGgufDir(d, 2))).then((r) => r.flat()),
    Promise.all(lmStudioDirs.map((d) => scanGgufDir(d, 4))).then((r) => r.flat()),
    Promise.all(downloadDirs.map((d) => scanGgufDir(d, 1))).then((r) => r.flat()),
    probeOllamaModels()
  ]);

  const seenPaths = new Set<string>();
  const out: DiscoveredModel[] = [];

  const pushFile = (source: DiscoveredModel["source"], file: string, bytes: number) => {
    const norm = path.normalize(file).toLowerCase();
    if (seenPaths.has(norm)) return;
    seenPaths.add(norm);
    const sizeGb = toGb(bytes);
    const baseName = path.basename(file, ".gguf");
    const fit = assessCompatibility(sizeGb, sys);
    const isActive =
      cfg.activeProviderId === "local-llama" &&
      baseName.toLowerCase() === cfg.modelName.toLowerCase();
    out.push({
      id: `${source}:${baseName}`,
      name: baseName,
      source,
      path: file,
      sizeGb,
      ...fit,
      active: isActive
    });
  };

  for (const f of kitsuneFiles) pushFile("kitsune", f.file, f.bytes);
  for (const f of lmFiles) pushFile("lm-studio", f.file, f.bytes);
  for (const f of dlFiles) pushFile("local-file", f.file, f.bytes);

  for (const m of ollamaTags) {
    const sizeGb = m.bytes ? toGb(m.bytes) : null;
    const fit = assessCompatibility(sizeGb, sys);
    out.push({
      id: `ollama:${m.name}`,
      name: m.name,
      source: "ollama",
      baseUrl: "http://127.0.0.1:11434/v1",
      sizeGb,
      ...fit,
      active: cfg.activeProviderId === "local-ollama" && cfg.modelName === m.name
    });
  }

  return out;
}

export function buildRecommendations(sys: SystemInfo, discovered: DiscoveredModel[]): RecommendedModel[] {
  const scored = MODEL_CATALOG.map((entry) => {
    const sizeGb = toGb(entry.sizeBytes);
    const fit = assessCompatibility(sizeGb, sys);
    const match = discovered.find(
      (d) =>
        d.path &&
        path.basename(d.path).toLowerCase() === entry.filename.toLowerCase()
    );
    const enoughDisk = sys.freeDiskGb == null || sys.freeDiskGb >= sizeGb + 0.5;
    return {
      ...entry,
      sizeGb,
      installed: Boolean(match),
      ...(match?.path ? { installedPath: match.path } : {}),
      ...fit,
      enoughDisk,
      recommended: false
    };
  });

  // Pick the largest model that is optimal or hybrid (fallback to compact 1.7B)
  const best =
    [...scored].reverse().find((m) => m.compatibility === "optimal") ??
    [...scored].reverse().find((m) => m.compatibility === "hybrid") ??
    scored.find((m) => m.id === "qwen3-4b-q4_k_m" && m.compatibility === "tight") ??
    scored[0];
  if (best) best.recommended = true;

  return scored;
}

/* ── Download manager (single active download) ──────────────────────────── */

let activeDownload: ModelDownloadState = {
  id: "",
  filename: "",
  state: "idle",
  downloadedBytes: 0,
  totalBytes: 0,
  percent: 0,
  speedMBps: null,
  etaSeconds: null
};
let activeAbort: AbortController | null = null;

export function getDownloadState(): ModelDownloadState {
  return { ...activeDownload };
}

export function cancelModelDownload(): ModelDownloadState {
  activeAbort?.abort();
  activeAbort = null;
  if (activeDownload.state === "downloading") {
    activeDownload = { ...activeDownload, state: "cancelled", speedMBps: null, etaSeconds: null };
  }
  return getDownloadState();
}

export async function startModelDownload(
  modelId: string,
  sys: SystemInfo,
  onFinished?: (destPath: string, modelName: string) => Promise<void>
): Promise<ModelDownloadState> {
  const entry = MODEL_CATALOG.find((m) => m.id === modelId);
  if (!entry) throw new Error(`Unknown model id: ${modelId}`);

  const dest = path.join(MODELS_DIR, entry.filename);
  if (existsSync(dest)) {
    const st = await stat(dest);
    if (st.size >= entry.sizeBytes * 0.95) {
      activeDownload = {
        id: entry.id,
        filename: entry.filename,
        state: "ready",
        downloadedBytes: st.size,
        totalBytes: st.size,
        percent: 100,
        speedMBps: null,
        etaSeconds: 0,
        destPath: dest
      };
      if (onFinished) await onFinished(dest, path.basename(dest, ".gguf"));
      return getDownloadState();
    }
  }

  const neededGb = toGb(entry.sizeBytes) + 0.5;
  if (sys.freeDiskGb != null && sys.freeDiskGb < neededGb) {
    throw new Error(`Not enough free disk space (${sys.freeDiskGb} GB free, need ${neededGb.toFixed(1)} GB).`);
  }

  if (activeDownload.state === "downloading") {
    throw new Error(`Already downloading ${activeDownload.filename}. Cancel it first.`);
  }

  await mkdir(MODELS_DIR, { recursive: true });
  const part = `${dest}.part`;
  await rm(part, { force: true }).catch(() => {});

  const ac = new AbortController();
  activeAbort = ac;
  activeDownload = {
    id: entry.id,
    filename: entry.filename,
    state: "downloading",
    downloadedBytes: 0,
    totalBytes: entry.sizeBytes,
    percent: 0,
    speedMBps: 0,
    etaSeconds: null,
    destPath: dest
  };

  void (async () => {
    try {
      const res = await fetch(entry.url, { signal: ac.signal, redirect: "follow" });
      if (!res.ok || !res.body) {
        throw new Error(`Download failed: HTTP ${res.status}`);
      }
      const total = Number(res.headers.get("content-length")) || entry.sizeBytes;
      activeDownload.totalBytes = total;

      const ws = createWriteStream(part);
      const reader = res.body.getReader();
      const started = Date.now();

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!ws.write(value)) {
          await new Promise<void>((resolve) => ws.once("drain", resolve));
        }
        activeDownload.downloadedBytes += value.byteLength;
        activeDownload.percent = Math.min(99, Math.round((activeDownload.downloadedBytes / total) * 100));
        const elapsed = Math.max((Date.now() - started) / 1000, 0.25);
        const bytesPerSec = activeDownload.downloadedBytes / elapsed;
        activeDownload.speedMBps = Math.round((bytesPerSec / 1024 ** 2) * 10) / 10;
        const remain = Math.max(total - activeDownload.downloadedBytes, 0);
        activeDownload.etaSeconds = bytesPerSec > 0 ? Math.round(remain / bytesPerSec) : null;
      }

      await new Promise<void>((resolve, reject) => {
        ws.on("finish", resolve);
        ws.on("error", reject);
        ws.end();
      });

      await rename(part, dest);
      activeDownload = {
        ...activeDownload,
        state: "ready",
        downloadedBytes: total,
        percent: 100,
        speedMBps: null,
        etaSeconds: 0,
        destPath: dest
      };
      if (onFinished) {
        await onFinished(dest, path.basename(dest, ".gguf"));
      }
    } catch (err) {
      await rm(part, { force: true }).catch(() => {});
      if (ac.signal.aborted) {
        activeDownload = { ...activeDownload, state: "cancelled", speedMBps: null, etaSeconds: null };
      } else {
        activeDownload = {
          ...activeDownload,
          state: "failed",
          speedMBps: null,
          etaSeconds: null,
          error: err instanceof Error ? err.message : String(err)
        };
      }
    } finally {
      if (activeAbort === ac) activeAbort = null;
    }
  })();

  return getDownloadState();
}

/* ── Local llama-server discovery & restart ────────────────────────────── */

export function findLlamaServerBinary(): string | null {
  const candidates = [
    process.env.KITSUNE_LLAMA_BIN,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Kitsune", "tools", "llama-server.exe") : undefined,
    path.resolve(ENGINE_HOME, "..", "apps", "desktop", "binaries", "tools", "llama-server.exe"),
    path.resolve(process.cwd(), "apps", "desktop", "binaries", "tools", "llama-server.exe")
  ].filter((x): x is string => Boolean(x));
  return candidates.find((p) => existsSync(p)) ?? null;
}

export async function restartLocalLlamaServer(
  modelPath: string,
  contextLen = 16384
): Promise<{ started: boolean; message: string }> {
  const bin = findLlamaServerBinary();
  if (!bin) {
    return {
      started: false,
      message: "Saved active model; llama-server.exe was not found on disk to auto-restart."
    };
  }
  if (!existsSync(modelPath)) {
    throw new Error(`Model file not found: ${modelPath}`);
  }

  // Stop any existing listener on :8080 so the new model binds cleanly
  if (process.platform === "win32") {
    await execFileAsync(
      "powershell",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
      ],
      { timeout: 5000 }
    ).catch(() => {});
  }

  const child = spawn(
    bin,
    [
      "-m",
      modelPath,
      "-c",
      String(contextLen),
      "--fit",
      "off",
      "-ngl",
      "auto",
      "-ctk",
      "q8_0",
      "-ctv",
      "q8_0",
      "--host",
      "127.0.0.1",
      "--port",
      "8080"
    ],
    {
      cwd: path.dirname(bin),
      detached: true,
      stdio: "ignore",
      windowsHide: true
    }
  );
  child.unref();

  return {
    started: true,
    message: `Started llama-server on :8080 with ${path.basename(modelPath)}. Waiting a few seconds for weights to load.`
  };
}

export async function testProviderEndpoint(opts: {
  baseUrl: string;
  apiKey?: string;
  model: string;
}): Promise<{ ok: boolean; latencyMs: number; models?: string[]; error?: string }> {
  const started = Date.now();
  const base = opts.baseUrl.replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(opts.apiKey ? { authorization: `Bearer ${opts.apiKey}` } : {})
      },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model: opts.model,
        messages: [{ role: "user", content: "Reply with just: ok" }],
        max_tokens: 12,
        temperature: 0
      })
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return { ok: false, latencyMs, error: `HTTP ${res.status}: ${txt.slice(0, 180) || res.statusText}` };
    }
    return { ok: true, latencyMs };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}
