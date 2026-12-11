/**
 * OMA factory (decisions: adopt @open-multi-agent/core, D2 in decisions.md Â§2).
 *
 * Local first: provider 'openai' with our llama-server baseURL (any OpenAI-
 * compatible provider works via the registry). Budgets + LoopDetector + FileStore
 * checkpoints come from OMA; our AICallFn adapter stays available for the
 * @openmaic/generation pipeline (Step 7), which OMA does not drive.
 */
import { OpenMultiAgent } from "@open-multi-agent/core";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { EngineConfig, ProviderRegistry } from "../config.js";
import { providerConfig } from "../config.js";

const CHECKPOINT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".kitsune", "checkpoints");

export interface OmaOptions {
  maxTurnsPerAgent?: number; // OMA default 10
  maxTokenBudget?: number; // lower-scope wins (docs: budgets-and-limits)
  egressPolicy?: "offline" | "allowlist";
  allow?: string[]; // hostnames when egressPolicy is 'allowlist'
}

export function createOma(opts: OmaOptions = {}) {
  const mode = opts.egressPolicy ?? "offline";
  // Budgets live on the AgentConfig (per-agent, lower scope wins) â€” applied when
  // the team is built in the next slice; the constructor takes provider + egress.
  return new OpenMultiAgent({
    defaultProvider: "openai",
    defaultModel: "kitsune-local",
    // local llama-server needs no key; egress guard keeps us honest
    egressPolicy: mode === "offline" ? { mode: "offline" as const } : { mode: "allowlist" as const, allowedOrigins: opts.allow ?? [] }
  });
}

/** Per-agent budget fields (AgentConfig; docs: budgets-and-limits). */
export function agentBudgets(opts: OmaOptions = {}) {
  return {
    ...(opts.maxTurnsPerAgent ? { maxTurnsPerAgent: opts.maxTurnsPerAgent } : {}),
    ...(opts.maxTokenBudget ? { maxTokenBudget: opts.maxTokenBudget } : {})
  };
}

/** Per-provider OMA base wiring (chat provider resolved from the registry). */
export function providerBase(cfg: EngineConfig, reg: ProviderRegistry): { baseUrl: string; model: string } {
  const providerId = reg.slots.chat ?? reg.providers[0]?.id;
  if (!providerId) throw new Error("no chat provider configured");
  const resolved = providerConfig(reg, providerId);
  return { baseUrl: resolved.modelBaseUrl, model: resolved.modelName || cfg.modelName };
}

export { CHECKPOINT_DIR };