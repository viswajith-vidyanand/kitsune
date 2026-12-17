/**
 * Player — ported 1:1 from the owner's player mockup:
 * Contextual header bar (Library / Lesson Title / Step counter / Hide Chrome),
 * autonomous roaming fox teacher stage (left, 240px) with typewriter speech,
 * sequential progress path (unlocks in order), module progress bar, and unified
 * rendering of SlideCanvas (@openmaic/renderer), VideoScene, and QuizScene.
 */
import { useCallback, useState } from "react";
import { SlideCanvas } from "@openmaic/renderer";
import type { Slide } from "@openmaic/dsl";
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { gradeQuestion } from "../lib/format";
import type { QuizQuestion } from "../components/QuizScene";
import { QuizScene } from "../components/QuizScene";
import { VideoScene } from "../components/VideoScene";
import { TeacherSprite, TypewriterText, eventToState, type FoxState } from "../components/TeacherSprite";
import { db } from "../api/db";
import type { LessonScene } from "@kitsune/core";

const ICON: Record<string, string> = {
  slide: "article",
  quiz: "quiz",
  video: "smart_display",
  interactive: "science",
  whiteboard: "edit"
};

const MOOD_OFFSET: Record<string, [number, number]> = {
  pointing: [0, 18],
  idle: [0, 52],
  thinking: [0, 34],
  celebrating: [12, 10],
  sad: [0, 42]
};

const sceneQuestions = (scene: LessonScene): QuizQuestion[] =>
  ((scene.content as { questions?: QuizQuestion[] } | undefined)?.questions ?? []) as QuizQuestion[];

export function Player({ lessonId, onExit }: { lessonId: string; onExit: () => void }) {
  const { data, loading, error } = useAsync(() => engine.lesson(lessonId), [lessonId]);
  const teacher = useTeacherEvents();
  const [index, setIndex] = useState(0);
  const [unlocked, setUnlocked] = useState(0);
  const [qIndex, setQIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [answer, setAnswer] = useState("");
  const [verdict, setVerdict] = useState<{ correct: boolean; review: boolean; explanation: string } | null>(null);
  /** the learner's own words + confidence on this answer (teaching-methodology §5/§9) */
  const [reasoning, setReasoning] = useState("");
  const [confidence, setConfidence] = useState(1);
  const [hideChrome, setHideChrome] = useState(false);
  const [moodOverride, setMoodOverride] = useState<{ mood: FoxState; line?: string } | null>(null);

  const handleMood = useCallback((mood: FoxState, line?: string) => {
    setMoodOverride({ mood, line });
  }, []);

  const scenes: LessonScene[] = (data?.dsl?.modules ?? []).flatMap((m) => m.scenes ?? []);
  const safeIdx = Math.min(index, Math.max(scenes.length - 1, 0));
  const scene = scenes[safeIdx];

  const defaultMood: FoxState =
    scene?.type === "quiz" ? "thinking" : scene?.type === "video" ? "idle" : "pointing";
  const activeMood = moodOverride?.mood ?? (teacher ? eventToState(teacher) : defaultMood);
  const defaultSpeech =
    scene?.type === "quiz"
      ? "“Quiz unlocked! Think through each option carefully.”"
      : scene?.type === "video"
        ? "“Let’s watch this segment together—check the synced transcript.”"
        : "“Take your time on this slide, then unlock the next step.”";
  const speechLine = moodOverride?.line ?? (teacher?.text ? `“${teacher.text}”` : defaultSpeech);
  const [tx, ty] = MOOD_OFFSET[activeMood] ?? [0, 18];

  if (loading) {
    return (
      <main className="flex-1 flex items-center justify-center p-gutter-xl">
        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Opening the classroom…
        </p>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="flex-1 p-gutter-xl max-w-3xl mx-auto flex flex-col gap-gutter-md">
        <p className="font-body text-body-md text-light-error dark:text-dark-error">{error ?? "Classroom not found."}</p>
        <button type="button" onClick={onExit} className="self-start chip">
          ← Back to Library
        </button>
      </main>
    );
  }

  if (!scene) {
    return (
      <main className="flex-1 p-gutter-xl flex flex-col items-center justify-center gap-gutter-md text-center">
        <TeacherSprite state="thinking" loop size={128} className="w-32 h-32" />
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
          This classroom has no built scenes yet—check Now while the teacher finishes sketching Module 1.
        </p>
        <button type="button" className="chip" onClick={onExit}>
          ← Back to Library
        </button>
      </main>
    );
  }

  const questions = scene.type === "quiz" ? sceneQuestions(scene) : [];
  const question = questions[qIndex] ?? { type: "text", question: "(question missing)", answer: "", options: [] };
  const slide = (scene.content as { canvas?: Slide } | undefined)?.canvas;
  const videoMeta = scene.content as { clipTitle?: string; startSec?: number; durationSec?: number; transcript?: string; teacherComment?: string } | undefined;
  const completedCount = Math.max(data.progress.filter((p) => p.completed).length, unlocked);
  const left = Math.max(scenes.length - (safeIdx + 1), 0);

  const advance = () => {
    // Non-quiz scenes (slides, videos) record their completion here; quiz evidence
    // is already written per answer at grade time, so this must not overwrite it.
    if (scene.type !== "quiz") {
      engine
        .setProgress(lessonId, scene.id, true, null, { reasoning: null, confidence: null, correct: null })
        .catch(() => db.setProgress(lessonId, scene.id, true, null, { reasoning: null, confidence: null, correct: null }))
        .catch(() => {});
    }
    if (scene.type === "quiz" && qIndex < questions.length - 1) {
      setQIndex((q) => q + 1);
      setAnswer("");
      setReasoning("");
      setConfidence(1);
      setVerdict(null);
      setMoodOverride({ mood: "thinking", line: "“Here’s the next question!”" });
      return;
    }
    if (safeIdx >= scenes.length - 1) {
      onExit();
      return;
    }
    const nextIdx = safeIdx + 1;
    setUnlocked((u) => Math.max(u, nextIdx));
    jumpTo(nextIdx);
  };

  /** Move to a scene, resetting every piece of quiz state.
   *  Jumping without this left the previous quiz's qIndex/score/verdict in
   *  place: re-entering a quiz showed disabled options with a stale verdict, or
   *  the "(question missing)" fallback when the earlier quiz had more questions. */
  const jumpTo = (nextIdx: number) => {
    setIndex(nextIdx);
    setQIndex(0);
    setQuizScore(0);
    setAnswer("");
    setReasoning("");
    setConfidence(1);
    setVerdict(null);
    setMoodOverride(null);
  };

  return (
    <main className="flex-1 flex flex-col">
      {/* Contextual Sub-Header Bar */}
      <div className="px-gutter-lg py-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              arrow_back
            </span>
            <span className="font-label text-label-sm">Library</span>
          </button>
          <span className="text-light-outline-variant dark:text-dark-outline-variant">/</span>
          <span className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface line-clamp-1">
            {data.title}
          </span>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <span className="font-mono text-mono-sm px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface tabular-nums">
            Step {safeIdx + 1}/{scenes.length}
          </span>
          <button
            type="button"
            onClick={() => setHideChrome((h) => !h)}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform duration-state-change active:scale-95"
          >
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              {hideChrome ? "fullscreen_exit" : "fullscreen"}
            </span>
            <span className="font-label text-label-sm">{hideChrome ? "Show Chrome" : "Hide Chrome"}</span>
          </button>
        </div>
      </div>

      {/* Classroom Stage */}
      <div className="relative flex-1 p-gutter-lg max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-gutter-lg items-start">
        {/* Stage Left: Roaming Fox Teacher */}
        <aside className="lg:min-h-[420px] flex flex-col justify-start items-center">
          <div
            className="w-56 flex flex-col items-center gap-gutter-xs z-20 pointer-events-none"
            style={{
              transform: `translate3d(${tx}px, ${ty}px, 0)`,
              transition: "transform 700ms cubic-bezier(0.16, 1, 0.3, 1)"
            }}
          >
            <TeacherSprite state={activeMood} loop size={168} className="w-44 h-44" />
            <div className="w-full p-gutter-md rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm">
              <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface min-h-[60px]">
                <TypewriterText text={speechLine} speedMs={22} />
              </p>
            </div>
          </div>
        </aside>

        {/* Scene Center */}
        <section className="flex flex-col gap-gutter-md">
          {/* Sequential Progress Path */}
          <nav
            aria-label="Module progress path"
            className={`rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm transition-opacity duration-slide-enter ${
              hideChrome ? "opacity-30" : "opacity-100"
            }`}
          >
            <div className="flex items-center gap-gutter-sm flex-wrap">
              {scenes.map((s, i) => {
                const isCurrent = i === safeIdx;
                const isUnlocked = i <= unlocked || data.progress.some((p) => p.sceneId === s.id && p.completed);
                return (
                  <div key={s.id} className="flex items-center gap-gutter-sm">
                    {i > 0 && (
                      <span
                        className="material-symbols-outlined text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        aria-hidden="true"
                      >
                        arrow_forward
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => {
                        setMoodOverride(null);
                        jumpTo(i);
                      }}
                      className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors ${
                        isCurrent
                          ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                          : isUnlocked
                            ? "bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant"
                            : "bg-light-surface-container-high dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant opacity-60 cursor-not-allowed"
                      }`}
                    >
                      <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                        {!isUnlocked ? "lock" : ICON[s.type] ?? "article"}
                      </span>
                      <span>
                        {i + 1}. {s.type === "quiz" ? "Quiz" : s.type === "video" ? "Video" : "Slide"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Sequential · Unlocks in order
            </span>
          </nav>

          {/* Module Progress Bar */}
          <div
            className={`rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-xs flex flex-col gap-gutter-xs transition-opacity duration-slide-enter ${
              hideChrome ? "opacity-30" : "opacity-100"
            }`}
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">Module Progress</span>
              <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary tabular-nums">
                Step {safeIdx + 1} of {scenes.length} · {left > 0 ? `${left} left` : "Final Step!"}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-light-secondary dark:bg-dark-secondary transition-all duration-slide-enter"
                style={{ width: `${scenes.length ? ((safeIdx + 1) / scenes.length) * 100 : 0}%` }}
              />
            </div>
          </div>

          {/* Scene Content */}
          {scene.type === "quiz" ? (
            <QuizScene
              sceneId={scene.id}
              title={scene.title}
              eyebrow={`Step ${safeIdx + 1} · End-of-Module Quiz`}
              question={question}
              questionIndex={qIndex}
              questionTotal={Math.max(questions.length, 1)}
              score={quizScore}
              answer={answer}
              setAnswer={setAnswer}
              reasoning={reasoning}
              setReasoning={setReasoning}
              confidence={confidence}
              setConfidence={setConfidence}
              verdict={verdict}
              onGrade={() => {
                const res = gradeQuestion(question, answer);
                if (res.correct) setQuizScore((s) => s + 1);
                setVerdict(res);
                // the evidence is written the moment the answer is graded — never
                // at advance time, or every answer but the last would be lost.
                // The engine is the single writer (installed app AND dev browser);
                // the Tauri bridge is the native fallback when the engine is down.
                const evidence = { reasoning: reasoning.trim() || null, confidence, correct: res.correct };
                engine
                  .setProgress(lessonId, scene.id, true, res.correct ? 1 : null, evidence)
                  .catch(() => db.setProgress(lessonId, scene.id, true, res.correct ? 1 : null, evidence))
                  .catch(() => {});
              }}
              onNext={advance}
              onMood={handleMood}
            />
          ) : scene.type === "video" ? (
            <VideoScene
              title={scene.title}
              clipTitle={videoMeta?.clipTitle ?? scene.title}
              startSec={videoMeta?.startSec ?? 0}
              durationSec={videoMeta?.durationSec ?? 90}
              transcript={videoMeta?.transcript ?? ""}
              teacherComment={videoMeta?.teacherComment ?? `Watch this segment on ${scene.title}, then continue.`}
              watched={safeIdx < unlocked}
              onWatchDone={advance}
              onMood={handleMood}
            />
          ) : (
            <article className="paper-slide-enter rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-md">
                <div>
                  <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                    Step {safeIdx + 1} · {scene.type === "interactive" ? "Interactive Lab" : "Lecture Slide"}
                  </span>
                  <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                    {scene.title}
                  </h1>
                </div>
                <span className="font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {scene.actions?.length ?? 0} cues
                </span>
              </div>

              {slide ? (
                <div
                  className="w-full overflow-hidden rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container"
                  style={{ aspectRatio: "16 / 9" }}
                >
                  <SlideCanvas slide={slide} className="w-full h-full" />
                </div>
              ) : (
                <div className="p-gutter-lg rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                  <p className="font-body text-body-lg text-light-on-surface dark:text-dark-on-surface">{scene.title}</p>
                </div>
              )}

              <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  disabled={safeIdx === 0}
                  onClick={() => jumpTo(Math.max(0, safeIdx - 1))}
                  className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform active:scale-95 disabled:opacity-45"
                >
                  <span className="font-label text-label-lg">← Previous</span>
                </button>
                <button
                  type="button"
                  onClick={advance}
                  className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
                >
                  <span className="font-label text-label-lg">
                    {safeIdx < scenes.length - 1 ? "Mark Slide Done & Unlock Next" : "Finish & Open Recap"}
                  </span>
                  <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
            </article>
          )}

          {/* Chrome Footer Note */}
          <footer
            className={`rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md transition-opacity duration-slide-enter ${
              hideChrome ? "opacity-30" : "opacity-100"
            }`}
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Modules adapt dynamically—slides, video segments, and checks unlock in sequence.
            </span>
            <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary tabular-nums">
              {completedCount}/{scenes.length} cleared
            </span>
          </footer>
        </section>
      </div>
    </main>
  );
}
