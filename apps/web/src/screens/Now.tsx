/** Now — ported from the owner's now_active_jobs mockup: job cards with the
 *  fox + streaming status, module-by-module prepared states, finished list. */
import { engine } from "../api/engine";
import { useAsync, useJob, useTeacherEvents } from "../hooks";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";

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

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
      <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Now</h1>

      {!jobId && (
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Nothing building. Start a classroom from the Library.
        </p>
      )}

      {jobId && (
        <section className="flex flex-col gap-gutter-md">
          <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <TeacherSprite state={teacherState} size={96} className="w-24 h-24 shrink-0" />
              <div className="flex-1 flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-lg">
                    {job?.done ? (job.status === "succeeded" ? "Classroom ready" : "Paused — partially built") : "Building your classroom"}
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {ready}/{modules.length || 0} modules
                  </span>
                </div>
                <div className="h-2 w-full rounded-full" style={{ background: "var(--color-light-surface-container-highest)" }}>
                  <div
                    className="h-2 rounded-full transition-[width] duration-slide ease-slide"
                    style={{
                      width: `${modules.length ? (ready / modules.length) * 100 : 6}%`,
                      background: "var(--color-fox)"
                    }}
                  />
                </div>
                {job && !job.done && (
              <button className="self-start chip" onClick={onOpenPreparing}>
                See the workbench
              </button>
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
              </div>
            </div>

            <div className="flex flex-wrap gap-gutter-sm">
              {modules.map((m) => (
                <span
                  key={m.index}
                  className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm"
                  style={{
                    background: m.state === "ready" ? "var(--color-light-secondary-container)" : "var(--color-light-surface-container)",
                    color: m.state === "ready" ? "var(--color-light-on-secondary-container)" : "var(--color-light-on-surface-variant)"
                  }}
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    {m.state === "ready" ? "check" : m.state === "preparing" ? "hourglass_top" : "schedule"}
                  </span>
                  {m.index + 1}. {m.title}
                </span>
              ))}
            </div>

            {teacher?.text && (
              <div className="flex items-center gap-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm">
                <span className="font-label text-label-sm" style={{ color: "var(--color-fox)" }}>
                  teacher
                </span>
                <span className="font-body text-body-md">{teacher.text}</span>
              </div>
            )}

            {job?.done && job.result && (
              <button
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
                onClick={() => onPlay(job.result!.classroomId ?? job.result!.lessonId)}
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  play_arrow
                </span>
                <span className="font-label text-label-lg">
                  {job.status === "succeeded" ? "Enter the classroom" : "Open what's ready"}
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-gutter-sm">
        <h2 className="font-title text-title-lg">Finished</h2>
        {lessons.data?.slice(0, 6).map((l) => (
          <button
            key={l.id}
            className="flex items-center justify-between rounded bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm transition-transform duration-state-change ease-state-change active:scale-95"
            style={{ border: "none", cursor: "pointer", textAlign: "left" }}
            onClick={() => onPlay(l.id)}
          >
            <span className="font-label text-label-lg">{l.title}</span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {l.sceneCount} scenes
            </span>
          </button>
        ))}
      </section>
    </main>
  );
}