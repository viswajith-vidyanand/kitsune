/**
 * The generation runner (blueprint Step 7): background, serial, module-by-module.
 *
 * Class begins fast: module 0 builds first; modules 2..N follow in the same
 * background loop. Progress is written to the jobs table (UI polls), teacher
 * events are emitted for the sprite, and partial lessons are preserved — a
 * failed module never discards finished ones (review F7 semantics).
 */
import type { EngineStorage } from "../storage.js";
import type { EngineConfig } from "../config.js";
import { createLocalAICall } from "../model/aicallfn.js";
import { buildModule } from "./scenes.js";
import { transition, nextToBuild, readModules, initModules, type ModuleEntry } from "./queue.js";
import type { TeacherEventBus } from "../teacher/events.js";
import type { SceneSpec } from "./scenes.js";

export interface GenerateRequest {
  outlineId: string;
  outline: {
    title: string;
    description: string;
    modules: { id: string; title: string; summary: string; scenes: SceneSpec[] }[];
  };
}

export interface RunnerDeps {
  /** injectable for tests (scripted module builder); defaults to the real one */
  buildModuleFn?: typeof buildModule;
}

export class GenerationRunner {
  private running = new Set<string>();
  private buildModuleFn: typeof buildModule;

  constructor(
    private storage: EngineStorage,
    private cfg: EngineConfig,
    private bus: TeacherEventBus,
    deps: RunnerDeps = {}
  ) {
    this.buildModuleFn = deps.buildModuleFn ?? buildModule;
  }

  /** Start (or continue) a job in the background. Returns immediately. */
  start(jobId: string, req: GenerateRequest): void {
    if (this.running.has(jobId)) return;
    this.running.add(jobId);
    try {
      // own the queue: initialize if this job has no module manifest yet
      const job = this.storage.jobs.get(jobId) as { progress_json: string } | undefined;
      if (!job || readModules(job).length === 0) {
        this.storage.jobs.add(jobId, "classroom");
        initModules(
          this.storage,
          jobId,
          req.outline.modules.map((m, i) => ({ index: i, id: m.id, title: m.title, scenes: m.scenes.length }))
        );
      }
    } catch (err) {
      // a failure here used to leave jobId in `running` forever, so the job
      // could never be retried (start() returned early at the top)
      this.running.delete(jobId);
      throw err;
    }
    // A detached promise with no catch kills the WHOLE process (unhandled
    // rejection → Node exits). One SQLITE_BUSY or a throw inside the loop would
    // take the engine down permanently — no /api/jobs, no SSE, no tutor — until
    // a full relaunch. Instead: fail the job, keep the server alive.
    void this.loop(jobId, req)
      .catch((err) => {
        const message = err instanceof Error ? err.message : String(err);
        this.storage.jobs.update(
          jobId,
          "failed",
          { error: message },
          { error: `generation crashed: ${message}` }
        );
        this.bus.speech("Something went wrong mid-class — I saved what was finished. You can retry.");
      })
      .finally(() => this.running.delete(jobId));
  }

  private async loop(jobId: string, req: GenerateRequest): Promise<void> {
    const aiCall = createLocalAICall(this.cfg);
    const lessonId = `les_${jobId.slice(4)}`;
    this.bus.speech("Class is starting — building your first module while you get comfortable.");

    // Resume into whatever the previous run already built. The lesson row is
    // written with INSERT OR REPLACE, so starting from an empty `built` would
    // DISCARD modules that were already generated when this process died.
    const built: Record<string, unknown> = {};
    const existing = this.storage.lessons.get(lessonId) as
      | { dsl?: { modules?: unknown[] } }
      | undefined;
    for (const m of existing?.dsl?.modules ?? []) {
      const mod = m as { id?: string };
      if (mod?.id) built[mod.id] = m;
    }
    let lastWarning: string | undefined;
    for (;;) {
      const job = this.storage.jobs.get(jobId) as { progress_json: string } | undefined;
      const modules = readModules(job ?? { progress_json: "{}" });
      const next: ModuleEntry | undefined = nextToBuild(modules);
      if (!next) break;

      transition(this.storage, jobId, next.index, "preparing");
      const spec = req.outline.modules[next.index]!;
      const result = await this.buildModuleFn(spec, aiCall, {
        onEvent: (e) => {
          if (e.type === "scene:done") {
            this.bus.point(`${next.id}:${e.index}`); // sprite gestures at the finished scene
          }
        }
      });

      built[spec.id] = {
        id: spec.id,
        title: spec.title,
        summary: spec.summary,
        scenes: result.scenes.map((s) => ({ ...(s.scene as object), spec: s.spec }))
      };

      // persist the lesson after every module (crash-safe partial progress)
      this.storage.lessons.add({
        id: lessonId,
        title: req.outline.title,
        description: req.outline.description,
        dsl: { outline: req.outline, modules: Object.values(built), failures: result.failures }
      });

      if (result.failures.length > 0) {
        const firstFailure = result.failures[0];
        lastWarning = `${result.failures.length} scene(s) failed in ${spec.title}: ${firstFailure?.error ?? "unknown"}`;
        this.storage.jobs.update(jobId, "running", { modules, current: next.index, warning: lastWarning });
        this.bus.speech(`One scene in ${spec.title} didn't come out right — I saved the rest.`);
      }
      transition(this.storage, jobId, next.index, "ready");
    }

    const job = this.storage.jobs.get(jobId) as { progress_json: string } | undefined;
    const modules = readModules(job ?? { progress_json: "{}" });
    const ready = modules.filter((m) => m.state === "ready").length;
    // an empty manifest is NOT success — no plan means nothing was built
    const finalState = modules.length > 0 && ready === modules.length ? "succeeded" : "failed";
    this.storage.jobs.update(
      jobId,
      finalState,
      { modules },
      { lessonId, url: `kitsune://lesson/${lessonId}`, ...(lastWarning ? { warning: lastWarning } : {}) }
    );
    this.bus.speech(
      finalState === "succeeded"
        ? "Your classroom is ready. Let's begin."
        : "Some modules didn't finish — you can retry them or start with what's ready."
    );
  }
}