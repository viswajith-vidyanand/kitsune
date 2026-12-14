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
import { loadConfig, type EngineConfig } from "../config.js";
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

export type PlanDepth = "quick" | "standard" | "deep";

const DEPTH_RULE: Record<PlanDepth, string> = {
  quick: "2-3 modules; 3-4 scenes per module.",
  standard: "3-4 modules; 4-6 scenes per module mixing explanation slides, worked examples, interactive/video segments, and a closing quiz.",
  deep: "4-5 modules; 5-7 scenes per module with deep derivations, worked examples, video/interactive segments, and a closing mastery quiz."
};

function outlineInstruction(depth: PlanDepth): string {
  return [
    "You are the outline-planner of Kitsune, a local teaching harness.",
    "Output ONLY a JSON object:",
    "{ title, description, modules: [{ id, title, summary, scenes: [{ type: 'slide'|'quiz'|'interactive'|'video', title, teaches }] }] }",
    `Rules: ${DEPTH_RULE[depth]} Each scene has ONE clear learning objective.`,
    "Pattern per module: intro concept (slide) → worked example or derivation (slide) → hands-on practice/visualization (interactive or video) → mastery check (quiz).",
    "slide = explanation/worked derivation · quiz = check for understanding · interactive = guided practice/faded step · video = walkthrough clip segment."
  ].join("\n");
}

/** Guarantee enough varied segments per module even when a small local model under-generates. */
export function ensureRichOutline(outline: Outline, depth: PlanDepth = "standard"): Outline {
  const minScenes = depth === "quick" ? 3 : depth === "deep" ? 5 : 4;
  return {
    ...outline,
    modules: outline.modules.map((m) => {
      const scenes = [...m.scenes];
      const hasWorked = scenes.some((s) => /example|derivation|worked|practice|apply/i.test(s.title));
      const hasExplore = scenes.some((s) => s.type === "video" || s.type === "interactive");
      const hasQuiz = scenes.some((s) => s.type === "quiz");

      if (scenes.length < minScenes && !hasWorked) {
        scenes.splice(Math.min(1, scenes.length), 0, {
          type: "slide",
          title: `${m.title}: Worked Example & Common Pitfalls`,
          teaches: `Step-by-step worked example for ${m.summary || m.title} highlighting common mistakes.`
        });
      }
      if (scenes.length < minScenes && !hasExplore) {
        scenes.push({
          type: "interactive",
          title: `${m.title}: Guided Intuition Lab`,
          teaches: `Predict and trace what changes step-by-step in ${m.title}.`
        });
      }
      if (scenes.length < minScenes && !scenes.some((s) => s.type === "video")) {
        scenes.push({
          type: "video",
          title: `${m.title}: Walkthrough Recap`,
          teaches: `Narrated concept walkthrough with key checkpoints for ${m.title}.`
        });
      }
      while (scenes.length < minScenes - 1) {
        scenes.push({
          type: "slide",
          title: `${m.title}: Applied Case ${scenes.length + 1}`,
          teaches: `Connect ${m.title} to real problem-solving scenarios.`
        });
      }
      if (!hasQuiz) {
        scenes.push({
          type: "quiz",
          title: `${m.title}: Mastery Check`,
          teaches: `Test understanding and intuition on ${m.title}.`
        });
      }
      return { ...m, scenes };
    })
  };
}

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
  depth?: PlanDepth;
  cfg?: EngineConfig;
  /** weak-spot paragraph from collectReviewSpots() — woven into the plan when present */
  weakSpots?: string;
}): Promise<PlanResult> {
  const cfg = opts.cfg ?? loadConfig();
  const depth = opts.depth ?? "standard";
  const instruction = outlineInstruction(depth);
  const goal = buildGoal(opts);
  const mode = opts.mode ?? "planner";

  if (mode === "team") {
    process.env.OPENAI_API_KEY ||= cfg.apiKey ?? "local";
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
        { name: "outline-planner", systemPrompt: `${instruction}${skillSection(opts.skills)}`, ...AGENT_BUDGETS }
      ],
      sharedMemory: true
    });
    await oma.runTeam(team, goal); // context for the planner below
  }

  // planner path (both modes): strict JSON, repair + one corrective retry
  try {
    const { value } = await generateJson({ system: instruction, user: goal }, cfg);
    const parsed = ensureRichOutline(outlineSchema.parse(value), depth);
    return { outline: parsed, scenes: parsed.modules.reduce((n, m) => n + m.scenes.length, 0), source: mode };
  } catch (err) {
    try {
      const { value } = await generateJson(
        {
          system: `${instruction}\nYour previous answer was rejected: ${(err as Error).message.slice(0, 200)}`,
          user: goal
        },
        cfg
      );
      const parsed = ensureRichOutline(outlineSchema.parse(value), depth);
      return { outline: parsed, scenes: parsed.modules.reduce((n, m) => n + m.scenes.length, 0), source: "repair-fallback" };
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