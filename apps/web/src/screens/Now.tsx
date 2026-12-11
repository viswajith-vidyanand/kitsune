/**
 * Now — ported from the owner's design-v2 "Now · Active Jobs": fox + bubble,
 * running job cards with ring %, live phase + tok/s, ETA tick, and a separate
 * completed-jobs list.
 */
import { engine } from "../api/engine";
import { useAsync, useJob, useTeacherEvents } from "../hooks";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";
import { formatEtaShort } from "../lib/format";

interface ModuleRow { index: number; id: string; title: string; scenes: number; state: string }

export function Now({
  jobId,
  onPlay,
  onOpenPreparing
}: {
  jobId: string | null;
  onPlay: (lessonId: string) => void;
  onOpenPreparing: () => void;
}) {
  const { job, error } = useJob(jobId);
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const lessons = useAsync(() => engine.lessons(), [job?.done]);
  const modules = (job as unknown as { modules?: ModuleRow[] } | null)?.modules ?? [];
  const ready = modules.filter((m) => m.state === "ready").length;
  const pct = modules.length ? Math.round((ready / modules.length) * 100) : 0;
  const done = (lessons.data ?? []).filter((l) => l.sceneCount > 0 && l.completedScenes >= l.sceneCount);

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Now · Active Jobs</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Background module builds and transcriptions running on your local engine.
          </p>
        </div>
        <div className="w-44 flex flex-col items-center gap-gutter-xs shrink-0">
          <TeacherSprite state={teacherState} size={112} className="w-24 h-24" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
            <p className="font-label text-label-sm">{teacher?.text ?? "All quiet on the workbench."}</p>
          </div>
        </div>
      </div>

      {/* Running jobs */}
      <section aria-label="Running jobs" className="flex flex-col gap-gutter-md">
        {!jobId && (
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Nothing building right now.
          </p>
        )}
        {jobId && (
          <article className="job-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <div
                className="w-12 h-12 rounded-full border-4 flex items-center justify-center"
                style={{ borderColor: "var(--color-fox)" }}
              >
                <span className="font-mono text-mono-sm tabular-nums">{pct}%</span>
              </div>
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {(job as unknown as { title?: string })?.title ?? "Classroom build"}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Phase: {job?.done ? "finished" : "building"} {ready}/{modules.length} modules ·{" "}
                  <span className="font-mono text-mono-sm tabular-nums">{job?.tokPerSec ? `${job.tokPerSec.toFixed(1)} tok/s` : "measuring…"}</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {job?.etaSecondsRemaining != null ? formatEtaShort(job.etaSecondsRemaining) : "ETA pending"}
              </span>
              {!job?.done && (
                <button className="chip" onClick={onOpenPreparing}>
                  Workbench
                </button>
              )}
              {job?.done && job.result && (
                <button className="chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={() => onPlay(job.result!.classroomId ?? job.result!.lessonId)}>
                  Open
                </button>
              )}
            </div>
          </article>
        )}
        {job?.warning && (
          <p className="font-mono text-mono-sm" style={{ color: "var(--color-honey)" }}>
            {job.warning}
          </p>
        )}
        {error && (
          <p className="font-mono text-mono-sm" style={{ color: "var(--color-dark-error)" }}>
            {error}
          </p>
        )}
      </section>

      {/* Completed jobs */}
      <section aria-label="Completed jobs" className="flex flex-col gap-gutter-sm">
        <h2 className="font-title text-title-lg">Finished</h2>
        {done.map((l) => (
          <button
            key={l.id}
            className="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm flex items-center justify-between transition-transform duration-state-change ease-state-change active:scale-95"
            style={{ border: "none", cursor: "pointer", textAlign: "left" }}
            onClick={() => onPlay(l.id)}
          >
            <span className="font-label text-label-lg">{l.title}</span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {l.sceneCount} scenes · 100%
            </span>
          </button>
        ))}
        {done.length === 0 && (
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">No finished classrooms yet.</p>
        )}
      </section>
    </main>
  );
}