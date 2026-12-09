/**
 * createLocalAICall — adapts the local model to @openmaic/generation's AICallFn
 * contract: (system, user, images?) => Promise<string>.
 *
 * OpenAI-compatible chat completions carry images as content parts; llama-server
 * accepts the same shape for vision-capable models. Text-only models ignore them.
 */
import type { AICallFn } from "@openmaic/generation";
import { chatCompletion, type FetchLike } from "./client.js";
import type { EngineConfig } from "../config.js";

export interface AICallDeps {
  fetchImpl?: FetchLike;
  temperature?: number;
}

export function createLocalAICall(cfg: EngineConfig, deps: AICallDeps = {}): AICallFn {
  return async (system, user, images) => {
    const parts: unknown[] = [{ type: "text", text: user }];
    if (images?.length) {
      for (const url of images) parts.push({ type: "image_url", image_url: { url } });
    }
    const useParts = Boolean(images?.length);
    const result = await chatCompletion(
      {
        messages: [
          { role: "system", content: system },
          useParts
            ? ({ role: "user", content: parts as unknown as string } as never)
            : { role: "user", content: user }
        ],
        temperature: deps.temperature ?? 0.2
      },
      cfg,
      deps.fetchImpl
    );
    return result.content;
  };
}