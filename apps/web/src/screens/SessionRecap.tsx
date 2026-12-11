/**
 * SessionRecap — ported from the owner's session_recap mockup: celebration
 * header with fox + bubble, streak card, what-landed / to-review columns, and
 * the exit-ticket result.
 */
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";

export function SessionRecap({ lessonId, onContinue }: { lessonId: string; onContinue: () => void }) {
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const { data } = useAsync(() => engine.lesson(lessonId), [lessonId]);
  const scenes = (data?.lesson.dsl?.modules ?? []).flatMap((m: { scenes: unknown[] }) => m.scenes ?? []);
  const completed = data?.lesson.progress.filter((p) => p.completed) ?? [];
  const scores = data?.lesson.progress.filter((p) => p.quizScore != null) ?? [];

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-lg">
        <div className="flex items-center gap-gutter-lg">
          <div className="w-40 flex flex-col items-center gap-gutter-xs shrink-0">
            <TeacherSprite state={teacherState} size={128} className="w-28 h-28" />
            <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
              <p className="font-label text-label-sm">{teacher?.text ?? "That's a wrap — nice work."}</p>
            </div>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container self-start">
              Session Recap
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {data?.lesson.title ?? "Classroom"}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {completed.length}/{scenes.length || 1} scenes cleared
            </p>
          </div>
        </div>

        <div className="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-gutter-md">
          <span className="material-symbols-outlined text-headline-lg text-light-tertiary dark:text-dark-tertiary" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">
            local_fire_department
          </span>
          <div>
            <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">learning streak</p>
            <p className="font-headline text-title-lg">1 day</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg">What landed</h2>
          {scenes.slice(0, 5).map((s: { id: string; title: string }) => (
            <div key={s.id} className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-body-md" style={{ color: "var(--color-sage)" }} aria-hidden="true">
                check_circle
              </span>
              <span className="font-body text-body-md">{s.title}</span>
            </div>
          ))}
        </section>

        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg">To review next time</h2>
          {scores.filter((p) => !p.completed).length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Nothing queued — everything you answered landed. The teacher will weave last week's weak spots in automatically.
            </p>
          ) : (
            scores
              .filter((p) => !p.completed)
              .map((p) => (
                <div key={p.sceneId} className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-body-md" style={{ color: "var(--color-honey)" }} aria-hidden="true">
                    schedule
                  </span>
                  <span className="font-body text-body-md">{p.sceneId}</span>
                </div>
              ))
          )}
        </section>
      </div>

      <button
        className="self-start inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change active:scale-95"
        onClick={onContinue}
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          arrow_forward
        </span>
        <span className="font-label text-label-lg">Back to Library</span>
      </button>
    </main>
  );
}