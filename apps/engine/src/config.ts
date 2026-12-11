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
import { fileURLToPath } from "node:url";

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
}

export interface EngineConfig {
  port: number;
  /** llama-server OpenAI-compatible base, e.g. http://127.0.0.1:8080/v1 */
  modelBaseUrl: string;
  modelName: string;
  /** Context length the server was started with (decisions Â§3': pinned -c 16384). */
  contextLen: number;
  requestTimeoutMs: number;
  /** Optional bearer key (cloud providers); local servers need none. */
  apiKey?: string;
}

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadConfig(env = process.env): EngineConfig {
  return {
    port: Number(env.LEARNSMITH_ENGINE_PORT ?? 8781),
    modelBaseUrl: env.LEARNSMITH_MODEL_BASE_URL ?? "http://127.0.0.1:8080/v1",
    modelName: env.LEARNSMITH_MODEL_NAME ?? "qwen3-8b-q4_k_m",
    contextLen: Number(env.LEARNSMITH_MODEL_CONTEXT ?? 16384),
    requestTimeoutMs: Number(env.LEARNSMITH_MODEL_TIMEOUT_MS ?? 300_000),
    ...(env.LEARNSMITH_MODEL_API_KEY ? { apiKey: env.LEARNSMITH_MODEL_API_KEY } : {})
  };
}

const REGISTRY_PATH = path.join(APP_DIR, ".kitsune", "providers.json");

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
      name: "Local Ollama (embeddings)",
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
    return DEFAULT_REGISTRY;
  }
}

/** Registry view for the API: ids, names, models, slots â€” never apiKey. */
export function publicRegistry(reg: ProviderRegistry) {
  return {
    providers: reg.providers.map((p) => ({ id: p.id, name: p.name, baseUrl: p.baseUrl, hasKey: Boolean(p.apiKey), models: p.models })),
    slots: reg.slots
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
    modelName: p.models[0] ?? "",
    contextLen: Number(process.env.LEARNSMITH_MODEL_CONTEXT ?? 16384),
    requestTimeoutMs: Number(process.env.LEARNSMITH_MODEL_TIMEOUT_MS ?? 300_000),
    apiKey: p.apiKey
  };
}