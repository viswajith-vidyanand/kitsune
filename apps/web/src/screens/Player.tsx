/**
 * Player — ported from the owner's design-v2 "The Player": the roaming fox
 * teacher stage (left, 240px) with the speech bubble, the sequential lesson
 * path (slide → video → quiz, unlocking in order), module progress bar, and
 * the paper-slide scene card. Slide content renders through @openmaic/renderer.
 */
import { useState } from "react";
import { SlideCanvas } from "@openmaic/renderer";
import type { Slide } from "@openmaic/dsl";
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { gradeQuestion } from "../lib/format";
import type { QuizQuestion } from "../components/QuizScene";
import { QuizScene } from "../components/QuizScene";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";
import { db } from "../api/db";
import type { LessonScene } from "@kitsune/core";

const ICON: Record<string, string> = { slide: "article", quiz: "quiz", video: "smart_display", interactive: "science", whiteboard: "edit" };

const sceneQuestions = (scene: LessonScene): QuizQuestion[] =>
  ((scene.content as { questions?: QuizQuestion[] } | undefined)?.questions ?? []) as QuizQuestion[];

export function Player({ lessonId, onExit }: { lessonId: string; onExit: () => void }) {
  const { data, loading, error } = useAsync(() => engine.lesson(lessonId), [lessonId]);
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const [index, setIndex] = useState(0);
  const [unlocked, setUnlocked] = useState(0); // sequential gate: scenes complete in order
  const [qIndex, setQIndex] = useState(0); // current question inside a quiz scene
  const [answer, setAnswer] = useState("");
  const [verdict, setVerdict] = useState<{ correct: boolean; review: boolean; explanation: string } | null>(null);

  if (loading) {
    return (
      <main className="flex-1 flex items-center justify-center">
        <p className="font-mono text-mono-sm">opening the classroom…</p>
      </main>
    );
  }
  if (error || !data) {
    return (
      <main className="flex-1 p-gutter-lg">
        <p style={{ color: "var(--color-dark-error)" }}>{error ?? "lesson not found"}</p>
      </main>
    );
  }

  const scenes: LessonScene[] = (data.dsl?.modules ?? []).flatMap((m) => m.scenes ?? []);
  const safeIdx = Math.min(index, Math.max(scenes.length - 1, 0));
  const scene = scenes[safeIdx];
  const moduleDone = data.progress.filter((p) => p.completed).length;

  if (!scene) {
    return (
      <main className="flex-1 p-gutter-lg flex flex-col items-center justify-center gap-gutter-md text-center">
        <TeacherSprite state={teacherState} size={128} className="w-32 h-32" />
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          This classroom has no built scenes yet — check Now, the teacher is still sketching.
        </p>
        <button className="chip" onClick={onExit}>← Back to the library</button>
      </main>
    );
  }

  const questions = scene.type === "quiz" ? sceneQuestions(scene) : [];
  const question = questions[qIndex] ?? { type: "text", question: "(question missing)", answer: "", options: [] };
  const slide = (scene.content as { canvas?: Slide } | undefined)?.canvas;

  const advance = () => {
    db.setProgress(lessonId, scene.id, true).catch(() => {});
    if (scene.type === "quiz" && qIndex < questions.length - 1) {
      setQIndex((q) => q + 1); // next question inside this quiz
      setAnswer("");
      setVerdict(null);
      return;
    }
    setUnlocked((u) => Math.max(u, safeIdx + 1));
    setQIndex(0);
    setAnswer("");
    setVerdict(null);
    setIndex((i) => Math.min(i + 1, Math.max(scenes.length - 1, 0)));
  };

  return (
    <main className="relative flex-1 p-gutter-lg max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-gutter-lg items-start">
      {/* Stage Left — the autonomous roaming fox teacher */}
      <aside className="lg:min-h-[420px] flex flex-col justify-start items-center">
        <div className="w-56 flex flex-col items-center gap-gutter-xs z-20 pointer-events-none">
          <TeacherSprite state={teacherState} size={168} className="w-44 h-44" />
          <div className="w-full p-gutter-md rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm">
            <p className="font-body text-body-md min-h-[60px]">{teacher?.text ?? "Ready when you are."}</p>
          </div>
        </div>
      </aside>

      {/* Scene Center */}
      <section className="flex flex-col gap-gutter-md">
        {/* sequential lesson path */}
        <nav aria-label="Module progress path" className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm flex-wrap">
            {scenes.map((s, i) => (
              <div key={s.id} className="flex items-center gap-gutter-sm">
                {i > 0 && (
                  <span className="material-symbols-outlined text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
                    arrow_forward
                  </span>
                )}
                <button
                  onClick={() => i <= unlocked && setIndex(i)}
                  disabled={i > unlocked}
                  className="path-node inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-sm"
                  style={{
                    background: i === safeIdx ? "var(--color-fox)" : i < unlocked ? "var(--color-light-secondary-container)" : "var(--color-light-surface-container-high)",
                    color: i === safeIdx ? "#fff" : i < unlocked ? "var(--color-light-on-secondary-container)" : "var(--color-light-on-surface-variant)",
                    border: "none",
                    cursor: i <= unlocked ? "pointer" : "not-allowed",
                    opacity: i > unlocked ? 0.7 : 1
                  }}
                >
                  <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                    {i > unlocked ? "lock" : ICON[s.type] ?? "article"}
                  </span>
                  <span>
                    {i + 1}. {s.type === "quiz" ? "Quiz" : s.type === "video" ? "Video" : s.type === "slide" ? "Slide" : s.type.replace(/^\w/, (c) => c.toUpperCase())}
                  </span>
                </button>
              </div>
            ))}
          </div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Sequential · Unlocks in order</span>
        </nav>

        {/* module progress bar */}
        <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-xs flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-sm">Module Progress</span>
            <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary tabular-nums">
              Step {safeIdx + 1} of {scenes.length} · {Math.max(scenes.length - moduleDone, 0)} left
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-slide-enter"
              style={{ width: `${scenes.length ? (moduleDone / scenes.length) * 100 : 0}%`, background: "var(--color-sage)" }}
            />
          </div>
        </div>

        {/* the scene */}
        {scene.type === "quiz" ? (
          <QuizScene
            sceneId={scene.id}
            title={scene.title}
            question={question}
            questionIndex={qIndex}
            questionTotal={Math.max(questions.length, 1)}
            path={scenes.map((s, i) => ({
              label: `${i + 1}. ${s.title.slice(0, 18)}`,
              state: i <= unlocked ? (i === safeIdx ? "active" : "done") : ("locked" as const)
            }))}
            answer={answer}
            setAnswer={setAnswer}
            verdict={verdict}
            onGrade={() => setVerdict(gradeQuestion(question, answer))}
            onNext={advance}
          />
        ) : (
          <article className="scene-panel rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-md">
              <div>
                <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                  Step {safeIdx + 1} · {scene.type === "video" ? "Video Segment" : "Lecture Slide"}
                </span>
                <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">{scene.title}</h1>
              </div>
              <span className="font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {scene.actions?.length ?? 0} actions
              </span>
            </div>

            {slide ? (
              <div className="overflow-hidden rounded-md" style={{ background: "var(--color-light-surface-container-low)", aspectRatio: "16 / 9" }}>
                <SlideCanvas slide={slide} />
              </div>
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {scene.type === "video" ? "Video segment — the clip plays here with the synced transcript." : `${scene.type} scene`}
              </p>
            )}

            <div className="flex justify-between">
              <button className="chip" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={safeIdx === 0}>
                ← Back
              </button>
              <button className="chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={advance}>
                Next →
              </button>
            </div>
          </article>
        )}

        <button className="self-start chip" onClick={onExit}>
          ← Leave class
        </button>
      </section>
    </main>
  );
}