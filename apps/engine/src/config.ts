/** Engine configuration — env-driven, localhost-only (D13). */
export interface EngineConfig {
  port: number;
  /** llama-server OpenAI-compatible base, e.g. http://127.0.0.1:8080/v1 */
  modelBaseUrl: string;
  modelName: string;
  /** Context length the server was started with (decisions §3': pinned -c 16384). */
  contextLen: number;
  requestTimeoutMs: number;
}

export function loadConfig(env = process.env): EngineConfig {
  return {
    port: Number(env.LEARNSMITH_ENGINE_PORT ?? 8781),
    modelBaseUrl: env.LEARNSMITH_MODEL_BASE_URL ?? "http://127.0.0.1:8080/v1",
    modelName: env.LEARNSMITH_MODEL_NAME ?? "qwen3-8b-q4_k_m",
    contextLen: Number(env.LEARNSMITH_MODEL_CONTEXT ?? 16384),
    requestTimeoutMs: Number(env.LEARNSMITH_MODEL_TIMEOUT_MS ?? 300_000)
  };
}