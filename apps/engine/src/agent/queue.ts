/**
 * The staggered module queue (blueprint Step 5b, ui-spec §12/§14).
 *
 * Module 1 builds first (class begins fast); the rest queue behind it and the
 * prefetch of module N+1 starts when module N opens. States live in the jobs
 * table (progress_json carries the module manifest) so a restart can report
 * honestly instead of lying about "running" (Rust boot sweep, F7).
 */
import type { EngineStorage } from "../storage.js";

export type ModuleState = "planned" | "preparing" | "ready" | "failed";

export interface ModuleEntry {
  index: number;
  id: string;
  title: string;
  scenes: number;
  state: ModuleState;
}

export function readModules(job: { progress_json: string }): ModuleEntry[] {
  try {
    const p = JSON.parse(job.progress_json) as { modules?: ModuleEntry[] };
    return p.modules ?? [];
  } catch {
    return [];
  }
}

export function writeModules(job: { progress_json: string }, modules: ModuleEntry[]): string {
  return JSON.stringify({ ...JSON.parse(job.progress_json || "{}"), modules });
}

/** Queue all modules as planned, then mark module 0 preparing (class begins fast). */
export function initModules(
  storage: EngineStorage,
  jobId: string,
  modules: { index: number; id: string; title: string; scenes: number }[]
): ModuleEntry[] {
  const job = storage.jobs.get(jobId) as { progress_json: string } | undefined;
  const entries: ModuleEntry[] = modules.map((m) => ({ ...m, state: "planned" as ModuleState }));
  if (!job) return entries;
  // merge, never replace: an earlier `warning` (a scene that failed) used to be
  // dropped by this write, so the durable job record always reported null
  const progress = { ...safeParse(job.progress_json), modules: entries, current: 0 };
  storage.jobs.update(jobId, "running", progress);
  return entries;
}

export function transition(
  storage: EngineStorage,
  jobId: string,
  moduleIndex: number,
  state: ModuleState
): ModuleEntry[] {
  const job = storage.jobs.get(jobId) as { progress_json: string } | undefined;
  const modules = readModules(job ?? { progress_json: "{}" });
  const next = modules.map((m) => (m.index === moduleIndex ? { ...m, state } : m));
  if (job) {
    const progress = { ...safeParse(job.progress_json), modules: next, current: moduleIndex };
    storage.jobs.update(jobId, "running", progress);
  }
  return next;
}

function safeParse(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw || "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Which module should build next: first preparing/planned (prefetch next when current is ready). */
export function nextToBuild(modules: ModuleEntry[]): ModuleEntry | undefined {
  return modules.find((m) => m.state === "preparing") ?? modules.find((m) => m.state === "planned");
}