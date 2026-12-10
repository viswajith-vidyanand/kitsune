/**
 * QuizScene — ported from the owner's quiz_scene mockup: the sequential module
 * path (slides → video → quiz → done), the question card with option rows,
 * and the deterministic verdict states (correct / let's look again / not quite).
 */
import { gradeQuestion } from "../lib/format";

export interface QuizQuestion {
  type: string;
  question: string;
  options?: string[];
  answer: string;
  analysis?: string;
}

interface PathStep {
  label: string;
  state: "done" | "active" | "todo" | "locked";
}

export function QuizScene({
  sceneId,
  title,
  question,
  path,
  answer,
  setAnswer,
  verdict,
  onGrade,
  onNext
}: {
  sceneId: string;
  title: string;
  question: QuizQuestion;
  path: PathStep[];
  answer: string;
  setAnswer: (s: string) => void;
  verdict: { correct: boolean; review: boolean; explanation: string } | null;
  onGrade: () => void;
  onNext: () => void;
}) {
  const opts = (question.options ?? []).map((o, i) => ({ letter: String.fromCharCode(65 + i), label: o }));
  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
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
                  opacity: s.state === "locked" ? 0.55 : 1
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
      </nav>

      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
        <div>
          <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Check for understanding</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">{title}</h1>
        </div>

        <p className="font-body text-body-lg text-light-on-surface dark:text-dark-on-surface">{question.question}</p>

        <div className="grid gap-gutter-sm">
          {opts.map((o) => {
            const picked = answer === o.letter;
            const show = verdict && picked;
            return (
              <button
                key={o.letter}
                onClick={() => setAnswer(o.letter)}
                className="flex items-center gap-gutter-md rounded p-gutter-md text-left transition-colors duration-state-change"
                style={{
                  background: show ? (verdict.correct ? "var(--color-light-secondary-container)" : "var(--color-light-error-container)") : "var(--color-light-surface-container)",
                  border: `1px solid ${picked ? "var(--color-fox)" : "transparent"}`,
                  cursor: "pointer",
                  color: "inherit"
                }}
              >
                <span className="font-mono text-mono-sm">{o.letter}.</span>
                <span className="font-label text-label-lg">{o.label}</span>
                {show && <span className="ml-auto">{verdict.correct ? "✓" : "✗"}</span>}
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
              Next scene →
            </button>
          </div>
        )}
        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{sceneId}</p>
      </section>
    </main>
  );
}

export { gradeQuestion };