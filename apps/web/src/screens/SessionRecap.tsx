/**
 * SessionRecap — ported 1:1 from the owner's recap mockup:
 * Celebration Header (Fox + Streak Badge Card) → 2-Column Grid:
 * Left: 2-Question Exit Ticket derived from lesson content with verdict tinting & fox reaction
 * Right: What Landed chips, What to Review card, and Up Next / Continue CTA card.
 */
import { useMemo, useState } from "react";
import { engine } from "../api/engine";
import { useAsync } from "../hooks";
import { gradeQuestion } from "../lib/format";
import type { QuizQuestion } from "../components/QuizScene";
import { TeacherSprite, TypewriterText, type FoxState } from "../components/TeacherSprite";
import type { ReviewSpot } from "@kitsune/core";

export function SessionRecap({
  lessonId,
  streakDays = 1,
  onContinue,
  onReview
}: {
  lessonId: string;
  streakDays?: number;
  onContinue: () => void;
  /** jump into spaced review for this classroom's cues */
  onReview?: () => void;
}) {
  const { data } = useAsync(() => engine.lesson(lessonId), [lessonId]);
  /** the learner's real weak spots across every classroom (engine /api/review) */
  const { data: review } = useAsync(() => engine.review().catch(() => ({ spots: [], count: 0 })), []);
  const spots: ReviewSpot[] = review?.spots ?? [];
  const [picked, setPicked] = useState<Record<number, { opt: string; ok: boolean }>>({});
  const [foxMood, setFoxMood] = useState<FoxState>("congratulating");
  const [foxLine, setFoxLine] = useState("“Two quick exit questions!”");

  const scenes = (data?.dsl?.modules ?? []).flatMap((m) => m.scenes ?? []);
  const completedIds = new Set((data?.progress ?? []).filter((p) => p.completed).map((p) => p.sceneId));
  const completedScenes = scenes.filter((s) => completedIds.has(s.id));
  const toReview = scenes.filter((s) => !completedIds.has(s.id));

  const exitQuestions = useMemo(() => {
    const qs: QuizQuestion[] = [];
    for (const sc of scenes) {
      if (sc.type === "quiz") {
        const list = ((sc.content as { questions?: QuizQuestion[] } | undefined)?.questions ?? []) as QuizQuestion[];
        for (const q of list) {
          if (q.options?.length && qs.length < 2) qs.push(q);
        }
      }
    }
    if (qs.length > 0) return qs.slice(0, 2);
    return [
      {
        type: "single",
        question: `1. What was the main goal of "${data?.title ?? "this classroom"}"?`,
        options: ["Building intuition & checking understanding step by step", "Memorizing random facts without practice"],
        answer: "A"
      },
      {
        type: "single",
        question: "2. What should you revisit next session?",
        options: ["Skip everything and never review", "Revisit any flagged weak spots for spaced recall"],
        answer: "B"
      }
    ] as QuizQuestion[];
  }, [scenes, data?.title]);

  const exitTotal = exitQuestions.length;
  const exitDone = Object.keys(picked).length;
  const exitCorrect = Object.values(picked).filter((v) => v.ok).length;

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg pb-16">
      {/* Celebration Header + Streak + Fox */}
      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-lg">
        <div className="flex items-center gap-gutter-lg">
          <div className="w-40 flex flex-col items-center gap-gutter-xs shrink-0">
            <TeacherSprite state={foxMood} loop size={128} className="w-28 h-28" />
            <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
              <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                <TypewriterText text={foxLine} speedMs={22} />
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container self-start">
              Phase 5 · Session Recap
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Nice Work on {data?.title ?? "This Classroom"}!
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {completedScenes.length}/{Math.max(scenes.length, 1)} scenes cleared
            </p>
          </div>
        </div>

        {/* Streak Badge Card */}
        <div className="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-gutter-md">
          <span
            className="material-symbols-outlined text-headline-lg text-light-tertiary dark:text-dark-tertiary"
            style={{ fontVariationSettings: "'FILL' 1" }}
            aria-hidden="true"
          >
            local_fire_department
          </span>
          <div>
            <p className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {streakDays} Day Streak
            </p>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {completedScenes.length} scenes · {exitDone > 0 ? `${Math.round((exitCorrect / exitDone) * 100)}% exit check` : "exit check ready"}
            </span>
          </div>
        </div>
      </section>

      {/* 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
        {/* Exit Ticket */}
        <section
          aria-label="Exit ticket"
          className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {exitTotal}-Question Exit Ticket
            </h2>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {exitDone}/{exitTotal} · {exitTotal - exitDone > 0 ? `${exitTotal - exitDone} left` : "Complete!"}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
            <div
              className="h-full rounded-full bg-light-secondary dark:bg-dark-secondary transition-all duration-slide-enter"
              style={{ width: `${exitTotal ? (exitDone / exitTotal) * 100 : 0}%` }}
            />
          </div>

          {exitQuestions.map((eq, i) => (
            <div key={eq.question} className="flex flex-col gap-gutter-xs">
              <p className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{eq.question}</p>
              <div className="grid grid-cols-1 gap-gutter-xs">
                {(eq.options ?? []).map((rawOpt, oi) => {
                  const optObj =
                    typeof rawOpt === "string"
                      ? { value: String.fromCharCode(65 + oi), label: rawOpt }
                      : (rawOpt as { value?: string; label?: string });
                  const letter = optObj.value?.trim() || String.fromCharCode(65 + oi);
                  const optLabel = optObj.label ?? optObj.value ?? String(rawOpt);
                  const chosen = picked[i];
                  const isThis = chosen?.opt === letter;
                  return (
                    <button
                      key={`${letter}-${oi}`}
                      type="button"
                      onClick={() => {
                        const ok = gradeQuestion(eq, letter).correct;
                        setPicked((prev) => ({ ...prev, [i]: { opt: letter, ok } }));
                        if (ok) {
                          setFoxMood("celebrating");
                          setFoxLine("“Spot on! Ready for the next room!”");
                        } else {
                          setFoxMood("disappointed");
                          setFoxLine("“Close! Try the other option.”");
                        }
                      }}
                      className={`text-left px-gutter-md py-gutter-sm rounded border font-body text-body-md transition-colors duration-state-change ${
                        isThis
                          ? chosen.ok
                            ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-secondary dark:border-dark-secondary"
                            : "bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border-light-error dark:border-dark-error"
                          : "bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary"
                      }`}
                    >
                      {letter}. {optLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        {/* Right Column: What Landed + What to Review + Continue CTA */}
        <div className="flex flex-col gap-gutter-md">
          <section
            aria-label="What landed"
            className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg text-light-secondary dark:text-dark-secondary" aria-hidden="true">
                verified
              </span>
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">What Landed</h2>
            </div>
            <div className="flex flex-wrap gap-gutter-xs">
              {(completedScenes.length > 0 ? completedScenes : scenes).slice(0, 6).map((s) => (
                <span
                  key={s.id}
                  className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                >
                  {s.title}
                </span>
              ))}
            </div>
          </section>

          <section
            aria-label="What to review"
            className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-tertiary dark:border-dark-tertiary p-gutter-lg flex flex-col gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg text-light-tertiary dark:text-dark-tertiary" aria-hidden="true">
                refresh
              </span>
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">What to Review</h2>
            </div>

            {/* real review spots: answers the learner got wrong, with their own words */}
            {spots && spots.length > 0 ? (
              <div className="flex flex-col gap-gutter-sm">
                {spots.slice(0, 5).map((s) => (
                  <div key={`${s.lessonId}:${s.sceneId}`} className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {s.sceneTitle}
                      </span>
                      {s.confidence && (
                        <span
                          className="font-mono text-mono-xs px-gutter-xs py-0.5 rounded-full"
                          style={{
                            background:
                              s.confidence === "confident"
                                ? "var(--color-light-error-container)"
                                : "var(--color-light-surface-container-high)",
                            color: "var(--color-light-on-surface-variant)"
                          }}
                        >
                          {s.confidence}
                        </span>
                      )}
                    </div>
                    {s.reasoning && (
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        you said: “{s.reasoning}”
                      </span>
                    )}
                  </div>
                ))}
                <p className="font-mono text-mono-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-gutter-xs">
                  The fox weaves these into the next room — starting from where it broke.
                </p>
              </div>
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {toReview.length > 0
                  ? `${toReview.length} scene${toReview.length > 1 ? "s" : ""} remaining (${toReview[0]?.title}) — jump back in whenever you’re ready.`
                  : "Everything in this classroom landed cleanly! No weak spots queued."}
              </p>
            )}
          </section>

          <section className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Session Saved
              </span>
              <p className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Review these cues later</p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              {onReview && (
                <button
                  type="button"
                  onClick={onReview}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded border border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    style
                  </span>
                  Review cues
                </button>
              )}
              <button
                type="button"
                onClick={onContinue}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
              >
                <span className="font-label text-label-lg">Continue</span>
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                arrow_forward
              </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
