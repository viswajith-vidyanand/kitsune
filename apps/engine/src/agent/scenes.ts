/**
 * Scene generation (blueprint Step 7) — modules become classrooms.
 *
 * Each scene goes through OpenMAIC's proven engine driven by our local
 * AICallFn: generateSceneContent → generateSceneActions → buildCompleteScene.
 * Serial, one scene at a time (small local model), failures carry
 * `scene:{i}:{stage}` coordinates, completed scenes are preserved (a failed
 * scene never discards the module).
 */
import {
  generateSceneContent,
  generateSceneActions,
  buildCompleteScene,
  type SceneContentOptions,
  type AICallFn
} from "@openmaic/generation";
import type { SceneOutline } from "@openmaic/generation";

export interface SceneSpec {
  type: "slide" | "quiz" | "interactive" | "video";
  title: string;
  teaches: string;
}

export interface SceneFailure {
  index: number;
  stage: string; // content | actions | build
  error: string;
}

export interface BuiltScene {
  spec: SceneSpec;
  index: number;
  scene: unknown; // CompleteScene (DSL) — opaque to the engine, rendered by the UI
}

export interface ModuleBuildResult {
  moduleId: string;
  scenes: BuiltScene[];
  failures: SceneFailure[];
}

export interface BuildOptions {
  /** dry media: no image/video providers configured → all media flags off */
  mediaEnabled?: boolean;
  onEvent?: (e: { type: "scene:start" | "scene:done" | "scene:failed"; index: number; title: string; stage?: string }) => void;
}

/** Our module scene spec → the engine's SceneOutline contract. */
export function toSceneOutline(module: { id: string; title: string; summary: string }, spec: SceneSpec, index: number): SceneOutline {
  return {
    id: `${module.id}-s${index + 1}`,
    // the engine's scene types are slide/quiz/interactive/pbl; a "video" scene
    // is a slide whose writer brief embeds the clip (Kitsune's VideoScene).
    type: spec.type === "video" ? "slide" : spec.type,
    title: spec.title,
    description:
      spec.type === "video"
        ? `${spec.teaches} — this scene embeds a matching video segment (chapter-aligned transcript reference).`
        : spec.teaches,
    keyPoints: [spec.teaches],
    teachingObjective: spec.teaches,
    order: index,
    ...(spec.type === "quiz"
      ? { quizConfig: { questionCount: 3, difficulty: "medium" as const, questionTypes: ["single" as const, "text" as const] } }
      : {})
  } as SceneOutline;
}

/** Does a question carry an answer key at all? */
function hasAnswerKey(q: unknown): boolean {
  const a = (q as { answer?: unknown } | undefined)?.answer;
  if (Array.isArray(a)) return a.length > 0;
  if (typeof a === "string") return a.trim().length > 0;
  return a != null && a !== "";
}

/**
 * Drop quiz questions the model emitted without an answer key.
 *
 * The grader treats "no expected answer" as never correct
 * (`expected.length > 0 && …` in gradeQuestion), so such a question is
 * permanently unanswerable — the learner gets a wrong verdict no matter what
 * they type, and it is flagged for review instead. The local model emits one
 * occasionally; a quiz left with nothing gradeable fails the scene, which the
 * teacher reports honestly rather than shipping a broken check.
 */
export function sanitizeQuiz(scene: unknown): { scene: unknown; dropped: number } {
  const s = scene as { type?: string; content?: { questions?: unknown[] } } | undefined;
  if (s?.type !== "quiz" || !Array.isArray(s.content?.questions)) {
    return { scene, dropped: 0 };
  }
  const kept = s.content.questions.filter(hasAnswerKey);
  const dropped = s.content.questions.length - kept.length;
  s.content.questions = kept;
  return { scene: s, dropped };
}

/** Build one module's scenes, serially, preserving partial progress. */
export async function buildModule(
  module: { id: string; title: string; summary: string; scenes: SceneSpec[] },
  aiCall: AICallFn,
  opts: BuildOptions = {}
): Promise<ModuleBuildResult> {
  const scenes: BuiltScene[] = [];
  const failures: SceneFailure[] = [];
  const stageId = module.id;
  const contentOptions: SceneContentOptions = {
    assignedImages: [],
    imageMapping: {},
    visionEnabled: false,
    generatedMediaMapping: {}
  };

  for (let i = 0; i < module.scenes.length; i++) {
    const spec = module.scenes[i]!;
    const outline = toSceneOutline(module, spec, i);
    opts.onEvent?.({ type: "scene:start", index: i, title: spec.title });
    try {
      if (spec.type === "video") {
        let transcript = "";
        let teacherComment = `Walk through ${spec.title}: ${spec.teaches}`;
        try {
          const reply = await aiCall(
            "You write concise 4-sentence narrated study walkthrough scripts. Output plain sentences separated by periods.",
            `Module: ${module.title}. Segment: ${spec.title}. Goal: ${spec.teaches}. Write 4 crisp spoken teaching sentences.`
          );
          if (reply?.trim()) {
            transcript = reply.trim();
            teacherComment = transcript.split(/(?<=[.!?])\s+/)[0] ?? teacherComment;
          }
        } catch {
          transcript = `${spec.teaches}. Pay attention to the key causal mechanism here. Notice how changing the input shifts the behavior. Summarize this step before taking the check.`;
        }
        const scene = {
          id: `${module.id}-scene-${i + 1}`,
          type: "video",
          title: spec.title,
          content: {
            clipTitle: spec.title,
            startSec: i * 60,
            durationSec: 90,
            transcript:
              transcript ||
              `${spec.teaches}. Trace each step carefully in the walkthrough. Check how this links to the rest of ${module.title}.`,
            teacherComment
          },
          actions: [{ type: "speech", text: teacherComment }]
        };
        scenes.push({ spec, index: i, scene });
        opts.onEvent?.({ type: "scene:done", index: i, title: spec.title });
        continue;
      }

      const content = await generateSceneContent(outline, aiCall, contentOptions);
      if (!content) throw new Error("model returned no scene content");
      const actions = await generateSceneActions(outline, content, aiCall, contentOptions);
      const assembled = buildCompleteScene(outline, content, actions ?? [], stageId, {
        sceneId: `${module.id}-scene-${i + 1}`
      });
      if (!assembled) throw new Error("scene assembly rejected the content");
      const { scene, dropped } = sanitizeQuiz(assembled);
      // nothing gradeable left → this scene is broken, not partially built
      const built = scene as { type?: string; content?: { questions?: unknown[] } };
      if (built.type === "quiz" && (built.content?.questions ?? []).length === 0) {
        throw new Error(
          dropped > 0
            ? `every quiz question arrived without an answer key (${dropped} dropped)`
            : "quiz arrived with no questions"
        );
      }
      scenes.push({ spec, index: i, scene });
      opts.onEvent?.({ type: "scene:done", index: i, title: spec.title });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      failures.push({ index: i, stage: "build", error: `scene:${i + 1}:${message}` });
      opts.onEvent?.({ type: "scene:failed", index: i, title: spec.title, stage: "build" });
      // keep going: one bad scene must not kill the module (partial progress preserved)
    }
  }
  return { moduleId: module.id, scenes, failures };
}