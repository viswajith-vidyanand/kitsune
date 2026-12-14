/**
 * ModulePreparing — ported 1:1 from the owner's prep mockup:
 * Easel/Workbench card with Fox + typewriter bubble, progress bar with live %
 * and tok/s, 4-step checklist, and Open Module / Back to Library actions.
 */
import { useJob, useTeacherEvents } from "../hooks";
import { TeacherSprite, TypewriterText, eventToState } from "../components/TeacherSprite";
import { formatEtaShort } from "../lib/format";

export function ModulePreparing({
  jobId,
  moduleIndex,
  moduleTitle,
  onBack,
  onReady
}: {
  jobId: string | null;
  moduleIndex: number;
  moduleTitle: string;
  onBack: () => void;
  onReady?: (lessonId: string) => void;
}) {
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const { job } = useJob(jobId);

  const modules = job?.modules ?? [];
  const mod = modules[moduleIndex];
  const readyCount = modules.filter((m) => m.state === "ready").length;
  const firstReady = (modules[0]?.state ?? "planned") === "ready";
  const overallPct = modules.length ? Math.round((readyCount / modules.length) * 100) : 0;
  const tok = job?.tokPerSec ?? null;
  const lessonId = job?.result?.lessonId ?? (jobId ? `les_${jobId.slice(4)}` : null);

  const bubbleText = firstReady
    ? "“All packed! Module 1 is ready—let’s jump in!”"
    : teacher?.text
      ? `“${teacher.text}”`
      : "“Sketching your slides and checks on the easel…”";

  const steps: { label: string; state: "done" | "active" | "todo" }[] = [
    { label: "1. Diagrams extracted", state: (mod?.state ?? "planned") !== "planned" ? "done" : "active" },
    {
      label: "2. Drafting slides",
      state: mod?.state === "ready" ? "done" : mod?.state === "preparing" ? "active" : "todo"
    },
    {
      label: "3. Syncing video & examples",
      state: mod?.state === "ready" ? "done" : mod?.state === "preparing" ? "active" : "todo"
    },
    { label: "4. Writing quiz checks", state: mod?.state === "ready" ? "done" : "todo" }
  ];

  const phaseLabel =
    mod?.state === "ready"
      ? `Module ${moduleIndex + 1} is ready to teach!`
      : mod?.state === "preparing"
        ? "Drafting lecture slides & checks…"
        : mod?.state === "failed"
          ? "This module failed to build"
          : "Queued on the easel…";

  return (
    <main className="flex-1 p-gutter-lg max-w-4xl mx-auto w-full flex flex-col justify-center gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
        >
          <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
            arrow_back
          </span>
          <span className="font-label text-label-lg">Back to Library</span>
        </button>

        <span className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container tabular-nums">
          {mod?.state === "ready"
            ? `Module ${moduleIndex + 1} Ready`
            : `Building Module ${moduleIndex + 1} · ${
                job?.etaSecondsRemaining != null ? `~${formatEtaShort(job.etaSecondsRemaining)} ETA` : "measuring…"
              }`}
        </span>
      </div>

      <section
        aria-label="Module workbench"
        className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm grid grid-cols-1 md:grid-cols-[200px_1fr] gap-gutter-xl items-center"
      >
        <div className="flex flex-col items-center gap-gutter-sm">
          <TeacherSprite state={firstReady ? "celebrating" : teacherState === "idle" ? "thinking" : teacherState} loop size={144} className="w-36 h-36" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
            <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
              <TypewriterText text={bubbleText} speedMs={22} />
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-md">
          <div>
            <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
              {mod?.state === "ready" ? "Ready on the Easel" : "Still Being Built on the Easel"}
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-gutter-xs">
              Module {moduleIndex + 1}: {mod?.title ?? moduleTitle}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Your fox teacher builds Module 1 first so class starts fast while remaining modules cook in the background.
            </p>
          </div>

          {/* Progress Bar */}
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{phaseLabel}</span>
              <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary tabular-nums">
                {tok ? `${overallPct}% · ${tok.toFixed(1)} tok/s` : `${overallPct}%`}
              </span>
            </div>
            <div className="h-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-slide-enter ${
                  mod?.state === "ready"
                    ? "bg-light-secondary dark:bg-dark-secondary"
                    : mod?.state === "failed"
                      ? "bg-light-error dark:bg-dark-error"
                      : "bg-light-primary dark:bg-dark-primary"
                }`}
                style={{ width: `${Math.max(overallPct, mod?.state === "preparing" ? 25 : 5)}%` }}
              />
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {readyCount}/{modules.length} modules ready · {job?.scenesGenerated ?? 0}/{job?.totalScenes ?? 0} scenes
            </span>
          </div>

          {/* Sequential Build Steps */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            {steps.map((s) => (
              <div
                key={s.label}
                className={`p-gutter-sm rounded flex items-center gap-gutter-sm ${
                  s.state === "done"
                    ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                    : s.state === "active"
                      ? "bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant"
                      : "bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant"
                }`}
              >
                <span
                  className={`material-symbols-outlined text-label-lg ${
                    s.state === "active" ? "text-light-primary dark:text-dark-primary" : ""
                  }`}
                  aria-hidden="true"
                >
                  {s.state === "done" ? "check_circle" : s.state === "active" ? "brush" : "schedule"}
                </span>
                <span className="font-label text-label-sm">{s.label}</span>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
            {firstReady && lessonId && onReady && (
              <button
                type="button"
                onClick={() => onReady(lessonId)}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  play_arrow
                </span>
                <span className="font-label text-label-lg">Open Module 1</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform duration-state-change active:scale-95"
            >
              <span className="font-label text-label-lg">Return to Library While Waiting</span>
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
