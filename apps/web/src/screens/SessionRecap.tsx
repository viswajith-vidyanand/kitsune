/**
 * SessionRecap — ported from the owner's design-v2 "Session Recap": the
 * celebration header (fox + bubble, streak card), the 2-question exit ticket
 * with progress, and the what-landed / to-review columns.
 */
import { useState } from "react";
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";

export function SessionRecap({ lessonId, onContinue }: { lessonId: string; onContinue: () => void }) {
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const { data } = useAsync(() => engine.lesson(lessonId), [lessonId]);
  const [exitAnswers, setExitAnswers] = useState<Record<number, boolean>>({});

  const scenes = (data?.lesson.dsl?.modules ?? []).flatMap((m: { scenes: { id: string; title: string }[] }) => m.scenes ?? []) as { id: string; title: string }[];
  const completed = data?.lesson.progress.filter((p) => p.completed) ?? [];
  const exitTotal = 2;
  const exitDone = Object.keys(exitAnswers).length;

  const exitQuestions = [
    { q: "1. Why does randomizing election timeouts matter?", opts: ["Prevents repeated split votes", "Compresses log entries"] },
    { q: "2. How many votes wins in a 5-node cluster?", opts: ["3", "5"] }
  ];

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
      {/* celebration */}
      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-lg">
        <div className="flex items-center gap-gutter-lg">
          <div className="w-40 flex flex-col items-center gap-gutter-xs shrink-0">
            <TeacherSprite state={teacherState} size={128} className="w-28 h-28" />
            <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
              <p className="font-label text-label-sm">{teacher?.text ?? "That's a wrap — nice work."}</p>
            </div>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container self-start">
              Session Recap
            </span>
            <h1 className="font-headline text-headline-lg">{data?.lesson.title ?? "Classroom"}</h1>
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
            <p className="font-headline text-headline-md tabular-nums">1 Day Streak</p>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {completed.length} scenes learned
            </span>
          </div>
        </div>
      </section>

      {/* exit ticket + recap columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
        <section aria-label="Exit ticket" className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-lg">2-Question Exit Ticket</h2>
            <span className="font-mono text-mono-sm tabular-nums">{exitDone}/{exitTotal} · {Math.max(exitTotal - exitDone, 0)} left</span>
          </div>
          <div className="h-2 w-full rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
            <div className="h-full rounded-full transition-all duration-slide-enter" style={{ width: `${(exitDone / exitTotal) * 100}%`, background: "var(--color-sage)" }} />
          </div>
          {exitQuestions.map((eq, i) => (
            <div key={eq.q} className="flex flex-col gap-gutter-xs">
              <p className="font-label text-label-lg">{eq.q}</p>
              <div className="grid grid-cols-2 gap-gutter-xs">
                {eq.opts.map((o) => (
                  <button
                    key={o}
                    onClick={() => setExitAnswers((a) => ({ ...a, [i]: true }))}
                    className="text-left px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    style={{ cursor: "pointer", color: "inherit" }}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>

        <div className="flex flex-col gap-gutter-lg">
          <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-lg">What landed</h2>
            {scenes.slice(0, 5).map((s) => (
              <div key={s.id} className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-body-md" style={{ color: "var(--color-sage)" }} aria-hidden="true">
                  check_circle
                </span>
                <span className="font-body text-body-md">{s.title}</span>
              </div>
            ))}
          </section>

          <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-lg">To review next time</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Nothing queued — everything you answered landed. The teacher weaves last week's weak spots in automatically.
            </p>
          </section>
        </div>
      </div>

      <button
        onClick={onContinue}
        className="self-start inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change active:scale-95"
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          arrow_forward
        </span>
        <span className="font-label text-label-lg">Back to Library</span>
      </button>
    </main>
  );
}