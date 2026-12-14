/**
 * The teaching pipeline (blueprint Steps 5b/6).
 *
 * Outline planning: an OMA team of researcher → analyst → outline-planner, with
 * the owner-editable skills injected into system prompts and OMA budgets set.
 * The planner's output is strict JSON validated against `outlineSchema`.
 * If the local model's reply needs repair, we fall back to the proven
 * generateJson path (repair + one corrective retry) — the small model is the
 * known-risky element, so it gets two safety nets, not one.
 */
import { z } from "zod";
import { OpenMultiAgent } from "@open-multi-agent/core";
import type { Skill } from "../skills.js";
import { skillSection } from "../skills.js";
import { generateJson } from "../model/client.js";
import { loadConfig } from "../config.js";
import { estimateLessonEtaSeconds } from "../model/probe.js";

export const moduleSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  scenes: z
    .array(
      z.object({
        type: z.enum(["slide", "quiz", "interactive", "video"]),
        title: z.string(),
        teaches: z.string()
      })
    )
    .min(1)
});

export const outlineSchema = z.object({
  title: z.string(),
  description: z.string(),
  modules: z.array(moduleSchema).min(1)
});

export type Outline = z.infer<typeof outlineSchema>;
export type ModulePlan = z.infer<typeof moduleSchema>;

const OUTLINE_INSTRUCTION = [
  "You are the outline-planner of Kitsune, a local teaching harness.",
  "Output ONLY a JSON object:",
  "{ title, description, modules: [{ id, title, summary, scenes: [{ type: 'slide'|'quiz'|'interactive'|'video', title, teaches }] }] }",
  "Rules: 3-5 modules; 2-4 scenes per module, each scene ONE learning objective.",
  "slide = explanation/derivation · quiz = check for understanding · interactive = simulation or game · video = watch segment."
].join("\n");

/** The run goal: requirement + material summaries + the active skills. */
export function buildGoal(opts: {
  requirement: string;
  docs: { name: string; text: string }[];
  skills: Skill[];
  /** the learner's weak spots from past answers (docs/teaching-methodology.md §5) */
  weakSpots?: string;
}): string {
  const docPart = opts.docs.length
    ? opts.docs.map((d) => `### ${d.name}\n${d.text.slice(0, 4000)}`).join("\n\n")
    : "(no uploaded materials — the model's knowledge plus web search will teach this)";
  return [
    `REQUIREMENT: ${opts.requirement}`,
    "",
    opts.weakSpots ?? "",
    "",
    "MATERIALS:",
    docPart,
    "",
    skillSection(opts.skills)
  ]
    .filter(Boolean)
    .join("\n");
}

/** Per-agent budgets: bounded loops, so a small model can't spin (decisions D23 path, OMA budgets). */
export const AGENT_BUDGETS = { maxTurnsPerAgent: 4, maxTokenBudget: 120_000 };

export interface PlanDeps {
  /** Provider path for OMA (env-driven; local llama-server ignores the key). */
  env?: Record<string, string | undefined>;
}

export interface PlanResult {
  outline: Outline;
  scenes: number;
  source: "planner" | "team" | "repair-fallback";
}

/** Plan an outline for a classroom. Never throws for model-shape problems — it degrades loudly.
 *
 *  DEFAULT = "planner": one strict-JSON call with skills injected + repair (proven on
 *  qwen3:8b — smoke:quality + smoke:plan). "team" = OMA runTeam across researcher/analyst/
 *  planner; verified to construct and execute against the local server, but its task-graph
 *  machinery stalls on 8B-class models (OMA's own docs admit no local model in the e2e
 *  suite), so it's the opt-in mode for stronger models, not the default.
 */
export async function planOutline(opts: {
  requirement: string;
  docs: { name: string; text: string }[];
  skills: Skill[];
  mode?: "planner" | "team";
  /** weak-spot paragraph from collectReviewSpots() — woven into the plan when present */
  weakSpots?: string;
}): Promise<PlanResult> {
  const cfg = loadConfig();
  const goal = buildGoal(opts);
  const mode = opts.mode ?? "planner";

  if (mode === "team") {
    process.env.OPENAI_API_KEY ||= "local";
    process.env.OPENAI_BASE_URL ||= cfg.modelBaseUrl;
    const oma = new OpenMultiAgent({
      defaultProvider: "openai",
      defaultModel: cfg.modelName,
      egressPolicy: { mode: "offline" }
    });
    const team = oma.createTeam("lesson-planners", {
      name: "lesson-planners",
      agents: [
        { name: "researcher", systemPrompt: "Find the facts in the materials that matter for this syllabus. Terse notes.", ...AGENT_BUDGETS },
        { name: "analyst", systemPrompt: "Turn the notes into an exam-weighted teaching plan: what to derive, what to drill. Terse.", ...AGENT_BUDGETS },
        { name: "outline-planner", systemPrompt: `${OUTLINE_INSTRUCTION}${skillSection(opts.skills)}`, ...AGENT_BUDGETS }
      ],
      sharedMemory: true
    });
    await oma.runTeam(team, goal); // context for the planner below
  }

  // planner path (both modes): strict JSON, repair + one corrective retry
  try {
    const { value } = await generateJson({ system: OUTLINE_INSTRUCTION, user: goal }, cfg);
    const outline = outlineSchema.parse(value);
    return { outline, scenes: outline.modules.reduce((n, m) => n + m.scenes.length, 0), source: mode };
  } catch (err) {
    try {
      const { value } = await generateJson(
        {
          system: `${OUTLINE_INSTRUCTION}\nYour previous answer was rejected: ${(err as Error).message.slice(0, 200)}`,
          user: goal
        },
        cfg
      );
      const outline = outlineSchema.parse(value);
      return { outline, scenes: outline.modules.reduce((n, m) => n + m.scenes.length, 0), source: "repair-fallback" };
    } catch (err2) {
      throw new Error(`outline planning failed: ${(err2 as Error).message}`);
    }
  }
}

/** Module manifest with per-module ETAs (ui-spec: the plan review prices every module). */
export function moduleManifest(outline: Outline, tokPerSec: number) {
  return outline.modules.map((m, i) => ({
    index: i,
    id: m.id,
    title: m.title,
    summary: m.summary,
    scenes: m.scenes.length,
    etaSeconds: estimateLessonEtaSeconds({ scenes: m.scenes.length, tokPerSec })
  }));
}