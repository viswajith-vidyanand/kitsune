/**
 * QuizScene — ported from the owner's design-v2 "Quiz Scene": sequential path
 * with "Quiz Unlocked", Question N of M chip, quiz progress bar, the quiz
 * board with option rows, and the fox stage on the right (220px).
 */
import { TeacherSprite, eventToState } from "./TeacherSprite";
import { useTeacherEvents } from "../hooks";

export interface QuizQuestion {
  type: string;
  question: string;
  options?: string[];
  answer: string;
  analysis?: string;
}

interface PathStep { label: string; state: "done" | "active" | "todo" | "locked" }

export function QuizScene({
  sceneId,
  title,
  eyebrow,
  question,
  questionIndex,
  questionTotal,
  path,
  answer,
  setAnswer,
  verdict,
  onGrade,
  onNext
}: {
  sceneId: string;
  title: string;
  eyebrow?: string;
  question: QuizQuestion;
  questionIndex: number;
  questionTotal: number;
  path: PathStep[];
  answer: string;
  setAnswer: (s: string) => void;
  verdict: { correct: boolean; review: boolean; explanation: string } | null;
  onGrade: () => void;
  onNext: () => void;
}) {
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const opts = (question.options ?? []).map((o, i) => ({ letter: String.fromCharCode(65 + i), label: o }));
  const pct = questionTotal ? ((questionIndex + (verdict ? 1 : 0)) / questionTotal) * 100 : 0;

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
      {/* sequential path */}
      <nav aria-label="Module sequence" className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-xs">
          {path.map((s, i) => (
            <div key={s.label} className="flex items-center gap-gutter-xs">
              {i > 0 && (
                <span className="material-symbols-outlined text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
                  chevron_right
                </span>
              )}
              <span
                className="font-label text-label-sm inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full"
                style={{
                  background: s.state === "done" ? "var(--color-light-secondary-container)" : s.state === "active" ? "var(--color-fox)" : "var(--color-light-surface-container)",
                  color: s.state === "done" ? "var(--color-light-on-secondary-container)" : s.state === "active" ? "#fff" : "var(--color-light-on-surface-variant)",
                  opacity: s.state === "locked" ? 0.6 : 1
                }}
              >
                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                  {s.state === "done" ? "check_circle" : s.state === "active" ? "quiz" : "lock"}
                </span>
                {s.label}
              </span>
            </div>
          ))}
        </div>
        <span className="font-mono text-mono-sm px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container tabular-nums">
          Question {questionIndex + 1} of {questionTotal}
        </span>
      </nav>

      {/* quiz progress */}
      <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-label text-label-sm">Quiz Progress</span>
          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
            {questionIndex + 1} of {questionTotal} · {Math.max(questionTotal - questionIndex - 1, 0)} questions left
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
          <div className="h-full rounded-full transition-all duration-slide-enter" style={{ width: `${pct}%`, background: "var(--color-fox)" }} />
        </div>
      </div>

      {/* quiz board + fox */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-gutter-lg items-start">
        <section aria-label="Quiz question" className="rounded-xl bg-light-surface container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
          <div>
            <span className="font-label text-label-sm text-light-primary dark:text-primary">{eyebrow ?? title ?? "Check for understanding"}</span>
            <h1 className="font-headline text-headline-md mt-gutter-xs">{question.question}</h1>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {opts.map((o) => {
              const picked = answer === o.letter;
              const show = verdict && picked;
              return (
                <button
                  key={o.letter}
                  onClick={() => setAnswer(o.letter)}
                  className="quiz-opt text-left p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-lg transition-all duration-state-change active:scale-95"
                  style={{
                    borderColor: picked ? "var(--color-fox)" : undefined,
                    background: show ? (verdict.correct ? "var(--color-light-secondary-container)" : "var(--color-light-error-container)") : undefined,
                    cursor: "pointer",
                    color: "inherit"
                  }}
                >
                  {o.letter}. {o.label}
                  {show && <span className="ml-2">{verdict.correct ? "✓" : "✗"}</span>}
                </button>
              );
            })}
          </div>

          {!verdict ? (
            <button
              className="self-start inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change active:scale-95 disabled:opacity-60"
              onClick={onGrade}
              disabled={!answer}
            >
              <span className="font-label text-label-lg">Submit answer</span>
            </button>
          ) : (
            <div
              className="rounded p-gutter-lg"
              style={{
                background: verdict.correct ? "var(--color-light-secondary-container)" : "var(--color-light-error-container)",
                color: verdict.correct ? "var(--color-light-on-secondary-container)" : "var(--color-light-on-error-container)"
              }}
            >
              <p className="font-headline text-headline-md">
                {verdict.correct ? "Correct!" : verdict.review ? "Let's look at this one again" : "Not quite"}
              </p>
              {verdict.explanation && <p className="mt-1 font-body text-body-md">{verdict.explanation}</p>}
              <button className="mt-2 chip" onClick={onNext}>
                Next question →
              </button>
            </div>
          )}
          <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{sceneId}</p>

          {/* score + next */}
          <div className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              Score: {verdict?.correct ? 1 : 0} / {questionTotal}
            </span>
            <button
              onClick={onNext}
              className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
            >
              <span className="font-label text-label-lg">Next Question</span>
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">arrow_forward</span>
            </button>
          </div>
        </section>

        <aside className="flex flex-col items-center gap-gutter-xs p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
          <TeacherSprite state={teacherState} size={144} className="w-32 h-32" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
            <p className="font-label text-label-sm">{teacher?.text ?? "Take your time."}</p>
          </div>
        </aside>
      </div>
    </main>
  );
}