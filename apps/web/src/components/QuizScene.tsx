/**
 * QuizScene — ported 1:1 from the owner's quiz & player step-3 mockups:
 * Quiz Progress bar, question prompt, option rows (or short-answer textarea),
 * spring-pop Verdict Stamp, collapsible explanation box, and Score footer.
 */
import { useEffect } from "react";
import type { FoxState } from "./TeacherSprite";

export interface QuizQuestion {
  type: string;
  question: string;
  options?: (string | { value?: string; label?: string })[];
  answer?: unknown;
  analysis?: string;
}

/** How sure the learner is — a wrong answer given confidently is a misconception,
 *  a wrong guess is just a gap; the teacher treats them differently. */
const CONFIDENCE = [
  { n: 0, label: "Guessing" },
  { n: 1, label: "Unsure" },
  { n: 2, label: "Confident" }
] as const;

export function QuizScene({
  sceneId,
  eyebrow,
  question,
  questionIndex,
  questionTotal,
  score,
  answer,
  setAnswer,
  reasoning,
  setReasoning,
  confidence,
  setConfidence,
  verdict,
  onGrade,
  onNext,
  onMood
}: {
  sceneId: string;
  title?: string;
  eyebrow?: string;
  question: QuizQuestion;
  questionIndex: number;
  questionTotal: number;
  score: number;
  answer: string;
  setAnswer: (s: string) => void;
  /** the learner's own words — the teacher reads these (teaching-methodology §5) */
  reasoning: string;
  setReasoning: (s: string) => void;
  /** 0 = guessing, 1 = unsure, 2 = confident */
  confidence: number;
  setConfidence: (n: number) => void;
  verdict: { correct: boolean; review: boolean; explanation: string } | null;
  onGrade: () => void;
  onNext: () => void;
  onMood?: (mood: FoxState, line?: string) => void;
}) {
  const opts = (question.options ?? []).map((o, i) =>
    typeof o === "string"
      ? { letter: String.fromCharCode(65 + i), label: o }
      : {
          letter: o.value || String.fromCharCode(65 + i),
          label: o.label ?? String(o.value ?? "")
        }
  );
  const pct = questionTotal ? ((questionIndex + (verdict ? 1 : 0)) / questionTotal) * 100 : 0;
  const left = Math.max(questionTotal - questionIndex - 1, 0);

  useEffect(() => {
    if (!verdict || !onMood) return;
    if (verdict.correct) {
      onMood("celebrating", "“Nailed it! Spot-on intuition.”");
    } else {
      onMood("sad", "“Close! Let’s check the explanation together.”");
    }
  }, [verdict, onMood]);

  return (
    <div className="flex flex-col gap-gutter-md paper-slide-enter" data-scene-id={sceneId}>
      {/* Quiz Progress Bar */}
      <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">Quiz Progress</span>
          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
            {questionIndex + 1} of {questionTotal} · {left > 0 ? `${left} left` : "Last question!"}
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
          <div
            className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-slide-enter"
            style={{ width: `${Math.max(pct, 12)}%` }}
          />
        </div>
      </div>

      {/* Quiz Board */}
      <article
        aria-label="Quiz question"
        className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg"
      >
        <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-md">
          <div>
            <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
              {eyebrow ?? "End-of-Module Check"}
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-gutter-xs">
              {question.question}
            </h2>
          </div>

          {verdict && (
            <span
              className={`stamp-enter shrink-0 px-gutter-md py-gutter-xs rounded-full font-title text-title-lg ${
                verdict.correct
                  ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                  : "bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
              }`}
            >
              {verdict.correct ? "Correct!" : verdict.review ? "Review This" : "Not Quite"}
            </span>
          )}
        </div>

        {/* Options or Short-answer textarea */}
        {opts.length > 0 ? (
          <div className="grid grid-cols-1 gap-gutter-sm">
            {opts.map((o) => {
              const picked = answer === o.letter;
              const gradedPicked = verdict && picked;
              return (
                <button
                  key={o.letter}
                  type="button"
                  disabled={!!verdict}
                  onClick={() => setAnswer(o.letter)}
                  className={`quiz-opt text-left p-gutter-md rounded-md border font-body text-body-lg transition-all duration-state-change flex items-center justify-between ${
                    gradedPicked
                      ? verdict.correct
                        ? "bg-light-secondary-container dark:bg-dark-secondary-container border-light-secondary dark:border-dark-secondary text-light-on-secondary-container dark:text-dark-on-secondary-container"
                        : "bg-light-error-container dark:bg-dark-error-container border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container"
                      : picked
                        ? "bg-light-surface-container dark:bg-dark-surface-container-high border-light-primary dark:border-dark-primary text-light-on-surface dark:text-dark-on-surface"
                        : "bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary"
                  }`}
                >
                  <span>
                    {o.letter}. {o.label}
                  </span>
                  {gradedPicked && (
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      {verdict.correct ? "check_circle" : "cancel"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <textarea
            rows={3}
            disabled={!!verdict}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Type your answer…"
            className="w-full p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
          />
        )}

        {/* The learner's own words — optional, but this is how the teacher learns
            WHERE understanding broke, not just THAT it did (theory §5, §9). */}
        {!verdict && (
          <div className="flex flex-col gap-gutter-sm rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
            <label
              htmlFor={`reasoning-${sceneId}`}
              className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              Why do you think that?{" "}
              <span className="font-normal opacity-70">— optional, but it tells me exactly where to help</span>
            </label>
            <textarea
              id={`reasoning-${sceneId}`}
              rows={2}
              value={reasoning}
              onChange={(e) => setReasoning(e.target.value)}
              placeholder="Think out loud — even “I’m not sure why, I just guessed” is useful."
              className="w-full p-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
            />
            <div className="flex flex-wrap items-center gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mr-gutter-xs">
                How sure are you?
              </span>
              {CONFIDENCE.map((c) => (
                <button
                  key={c.n}
                  type="button"
                  aria-pressed={confidence === c.n}
                  onClick={() => setConfidence(c.n)}
                  className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm border transition-colors duration-state-change ${
                    confidence === c.n
                      ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary"
                      : "bg-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Repair: quote their own words back so the exact weak spot gets fixed */}
        {verdict && !verdict.correct && reasoning.trim() && (
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <strong>You said:</strong> “{reasoning.trim()}”{" "}
            <span className="opacity-70">— that’s the exact spot to repair.</span>
          </p>
        )}

        {/* Verdict Explanation */}
        {verdict && (
          <div
            className={`panel-enter p-gutter-md rounded-md border flex flex-col gap-gutter-xs ${
              verdict.correct
                ? "bg-light-secondary-container dark:bg-dark-secondary-container border-light-secondary dark:border-dark-secondary text-light-on-secondary-container dark:text-dark-on-secondary-container"
                : "bg-light-error-container dark:bg-dark-error-container border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container"
            }`}
          >
            <p className="font-label text-label-lg">
              {verdict.correct
                ? "Nice!"
                : `Expected answer: ${question.answer || "(review in notes)"}`}
            </p>
            {verdict.explanation && (
              <p className="font-body text-body-md">
                <strong>Explanation:</strong> {verdict.explanation}
              </p>
            )}
          </div>
        )}

        {/* Score + Check/Next Footer */}
        <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Score: {score} / {questionTotal}
          </span>

          {!verdict ? (
            <button
              type="button"
              disabled={!answer.trim()}
              onClick={onGrade}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95 disabled:opacity-50"
            >
              <span className="font-label text-label-lg">Check Answer</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onNext}
              className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
            >
              <span className="font-label text-label-lg">
                {questionIndex < questionTotal - 1 ? "Next Question" : "Finish Quiz"}
              </span>
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          )}
        </div>
      </article>
    </div>
  );
}
