/**
 * Engine configuration â€” env-driven, localhost-only (D13) + provider registry (D22).
 *
 * providers.json (in the app data dir) lets the user add ANY OpenAI-compatible
 * provider â€” local (llama.cpp, Ollama, LM Studio) or cloud (OpenAI, DeepSeek,
 * NVIDIA NIM, GLMâ€¦) â€” with their own key. Keys live in that file, which is
 * gitignored and never leaves the machine; the API never returns them.
 */
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ENGINE_HOME } from "./paths.js";

export interface Provider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string; // local providers need none
  models: string[];
}

export interface ProviderRegistry {
  providers: Provider[];
  slots: { chat?: string; embeddings?: string; asr?: string }; // provider ids
  activeModel?: string;
  activeLocalModelPath?: string;
  contextLen?: number;
}

export interface EngineConfig {
  port: number;
  /** llama-server OpenAI-compatible base, e.g. http://127.0.0.1:8080/v1 */
  modelBaseUrl: string;
  modelName: string;
  /** Context length the server was started with (decisions §3': pinned -c 16384). */
  contextLen: number;
  requestTimeoutMs: number;
  /** Optional bearer key (cloud providers); local servers need none. */
  apiKey?: string;
  activeProviderId?: string;
}

export function loadConfig(env = process.env): EngineConfig {
  return {
    port: Number(env.LEARNSMITH_ENGINE_PORT ?? 8781),
    modelBaseUrl: env.LEARNSMITH_MODEL_BASE_URL ?? "http://127.0.0.1:8080/v1",
    modelName: env.LEARNSMITH_MODEL_NAME ?? "qwen3-8b-q4_k_m",
    contextLen: Number(env.LEARNSMITH_MODEL_CONTEXT ?? 16384),
    // 10 minutes, not 5: the biggest scene type (an interactive, which emits a
    // large JSON spec) exceeded the old 300 s cap on this machine's 6 GB GPU and
    // lost a scene mid-build — the teacher reports the loss but the scene is
    // gone. A genuine hang is still caught; slow legitimate work is not.
    requestTimeoutMs: Number(env.LEARNSMITH_MODEL_TIMEOUT_MS ?? 600_000),
    activeProviderId: "local-llama",
    ...(env.LEARNSMITH_MODEL_API_KEY ? { apiKey: env.LEARNSMITH_MODEL_API_KEY } : {})
  };
}

const REGISTRY_PATH = path.join(ENGINE_HOME, "providers.json");
export const ACTIVE_MODEL_PATH_FILE = path.join(ENGINE_HOME, "active-model.txt");

const DEFAULT_REGISTRY: ProviderRegistry = {
  providers: [
    {
      id: "local-llama",
      name: "Local llama.cpp (default)",
      baseUrl: "http://127.0.0.1:8080/v1",
      models: ["qwen3-8b-q4_k_m"]
    },
    {
      id: "local-ollama",
      name: "Local Ollama",
      baseUrl: "http://127.0.0.1:11434/v1",
      models: ["embeddinggemma-2:270m", "qwen3:8b"]
    }
  ],
  slots: { chat: "local-llama", embeddings: "local-ollama" }
};

/** Read providers.json, creating a sane default on first run. */
export async function loadProviders(): Promise<ProviderRegistry> {
  try {
    return JSON.parse(await readFile(REGISTRY_PATH, "utf8")) as ProviderRegistry;
  } catch {
    await mkdir(path.dirname(REGISTRY_PATH), { recursive: true });
    await writeFile(REGISTRY_PATH, JSON.stringify(DEFAULT_REGISTRY, null, 2), "utf8");
    return structuredClone(DEFAULT_REGISTRY);
  }
}

/** Registry view for the API: ids, names, models, slots — never apiKey. */
export function publicRegistry(reg: ProviderRegistry) {
  return {
    providers: reg.providers.map((p) => ({
      id: p.id,
      name: p.name,
      baseUrl: p.baseUrl,
      hasKey: Boolean(p.apiKey),
      models: p.models
    })),
    slots: reg.slots,
    activeModel: reg.activeModel,
    activeLocalModelPath: reg.activeLocalModelPath,
    contextLen: reg.contextLen
  };
}

/** Persist the registry (gitignored location; keys never leave the machine). */
export async function saveProviders(reg: ProviderRegistry): Promise<void> {
  await mkdir(path.dirname(REGISTRY_PATH), { recursive: true });
  await writeFile(REGISTRY_PATH, JSON.stringify(reg, null, 2), "utf8");
}

/** Resolve a provider id to an EngineConfig-shaped view for the model client. */
export function providerConfig(reg: ProviderRegistry, id: string): EngineConfig {
  const p = reg.providers.find((x) => x.id === id);
  if (!p) throw new Error(`provider not found: ${id}`);
  return {
    port: Number(process.env.LEARNSMITH_ENGINE_PORT ?? 8781),
    modelBaseUrl: p.baseUrl,
    modelName: (reg.slots.chat === id && reg.activeModel ? reg.activeModel : p.models[0]) ?? "",
    contextLen: reg.contextLen ?? Number(process.env.LEARNSMITH_MODEL_CONTEXT ?? 16384),
    requestTimeoutMs: Number(process.env.LEARNSMITH_MODEL_TIMEOUT_MS ?? 600_000),
    apiKey: p.apiKey,
    activeProviderId: p.id
  };
}

/** Mutate the shared runtime EngineConfig from saved providers.json slots. */
export async function syncConfigFromRegistry(cfg: EngineConfig): Promise<EngineConfig> {
  const reg = await loadProviders();
  const chatId = reg.slots.chat;
  const active = chatId ? reg.providers.find((p) => p.id === chatId) : undefined;
  if (active) {
    cfg.modelBaseUrl = active.baseUrl.replace(/\/+$/, "");
    cfg.modelName = reg.activeModel || active.models[0] || cfg.modelName;
    cfg.activeProviderId = active.id;
    if (active.apiKey) cfg.apiKey = active.apiKey;
    else delete cfg.apiKey;
  }
  if (reg.contextLen) cfg.contextLen = reg.contextLen;
  return cfg;
}

/** Activate a provider/model slot and sync the live in-memory config. */
export async function setActiveChatProvider(
  cfg: EngineConfig,
  opts: { providerId: string; modelName?: string; contextLen?: number; localModelPath?: string }
): Promise<ProviderRegistry> {
  const reg = await loadProviders();
  const p = reg.providers.find((x) => x.id === opts.providerId);
  if (!p) throw new Error(`provider not found: ${opts.providerId}`);
  reg.slots.chat = p.id;
  if (opts.modelName) {
    reg.activeModel = opts.modelName;
    if (!p.models.includes(opts.modelName)) p.models = [opts.modelName, ...p.models];
  } else {
    reg.activeModel = p.models[0];
  }
  if (opts.contextLen) reg.contextLen = opts.contextLen;
  if (opts.localModelPath !== undefined) reg.activeLocalModelPath = opts.localModelPath || undefined;
  await saveProviders(reg);
  if (opts.localModelPath) {
    await mkdir(path.dirname(ACTIVE_MODEL_PATH_FILE), { recursive: true });
    await writeFile(ACTIVE_MODEL_PATH_FILE, opts.localModelPath, "utf8");
  }
  await syncConfigFromRegistry(cfg);
  return reg;
}