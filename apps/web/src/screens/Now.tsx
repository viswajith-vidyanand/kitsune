/**
 * Now — ported 1:1 from the owner's now mockup:
 * Fox + bubble header, Active Jobs cards (progress ring %, phase + tok/s,
 * ETA pill, Workbench/Open buttons), and Recent History list.
 */
import { engine } from "../api/engine";
import { useAsync, useJob, useTeacherEvents } from "../hooks";
import { TeacherSprite, TypewriterText, eventToState } from "../components/TeacherSprite";
import { formatEtaShort } from "../lib/format";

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
  const modules = job?.modules ?? [];
  const ready = modules.filter((m) => m.state === "ready").length;
  const pct = modules.length ? Math.round((ready / modules.length) * 100) : 0;
  const done = lessons.data ?? [];

  const bubbleText = jobId && !job?.done
    ? `“${ready}/${modules.length} modules humming along!”`
    : teacher?.text
      ? `“${teacher.text}”`
      : "“All quiet on the workbench.”";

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
          <TeacherSprite state={teacherState} loop size={112} className="w-24 h-24" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
            <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
              <TypewriterText text={bubbleText} speedMs={22} />
            </p>
          </div>
        </div>
      </div>

      {/* Active Jobs */}
      <section aria-label="Running jobs" className="flex flex-col gap-gutter-md">
        {!jobId && (
          <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No background jobs running right now. Start a new classroom to watch live progress here.
            </p>
          </div>
        )}
        {jobId && (
          <article className="job-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <div className="w-12 h-12 rounded-full border-4 border-light-primary dark:border-dark-primary flex items-center justify-center">
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">{pct}%</span>
              </div>
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {(job as unknown as { title?: string })?.title ?? "Classroom Module Build"}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Phase: {job?.done ? "Complete" : `Building ${ready}/${modules.length} modules`} ·{" "}
                  <span className="font-mono text-mono-sm tabular-nums">
                    {job?.tokPerSec ? `${job.tokPerSec.toFixed(1)} tok/s` : "measuring…"}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container tabular-nums">
                {job?.done
                  ? "Ready"
                  : job?.etaSecondsRemaining != null
                    ? `${formatEtaShort(job.etaSecondsRemaining)} ETA`
                    : "ETA pending"}
              </span>
              {!job?.done && (
                <button
                  type="button"
                  onClick={onOpenPreparing}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-lg active:scale-95"
                >
                  Workbench
                </button>
              )}
              {(ready > 0 || job?.done) && job?.result?.lessonId && (
                <button
                  type="button"
                  onClick={() => onPlay(job.result!.lessonId)}
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg active:scale-95"
                >
                  Open
                </button>
              )}
            </div>
          </article>
        )}
        {job?.warning && <p className="font-mono text-mono-sm text-light-tertiary dark:text-dark-tertiary">{job.warning}</p>}
        {error && <p className="font-mono text-mono-sm text-light-error dark:text-dark-error">{error}</p>}
      </section>

      {/* Recent History */}
      <section aria-label="Completed jobs" className="flex flex-col gap-gutter-sm">
        <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Recent History</h2>
        <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {done.map((l) => (
            <div key={l.id} className="p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-title-lg text-light-secondary dark:text-dark-secondary" aria-hidden="true">
                  check_circle
                </span>
                <div>
                  <p className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{l.title}</p>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {l.sceneCount} scenes · {l.completedScenes}/{l.sceneCount} cleared
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPlay(l.id)}
                className="px-gutter-md py-gutter-xs rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-lg"
              >
                Open
              </button>
            </div>
          ))}
          {done.length === 0 && (
            <p className="p-gutter-md font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No finished classrooms yet.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
