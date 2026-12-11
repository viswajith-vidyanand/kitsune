/**
 * Player — ported from the owner's the_player_classroom mockup: immersive
 * full-bleed (no rail), 240px teacher stage left + scene right, scene rail,
 * deterministic quiz grading, progress write-back, teacher events driving
 * the sprite.
 */
import { useState } from "react";
import { SlideCanvas } from "@openmaic/renderer";
import type { Slide } from "@openmaic/dsl";
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { gradeQuestion } from "../lib/format";
import { QuizScene } from "../components/QuizScene";
import { db } from "../api/db";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";

interface SceneShape {
  id: string;
  type: string;
  title: string;
  content?: { questions?: unknown[] };
  actions?: unknown[];
}

export function Player({ lessonId, onExit }: { lessonId: string; onExit: () => void }) {
  const { data, loading, error } = useAsync(() => engine.lesson(lessonId), [lessonId]);
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const [index, setIndex] = useState(0);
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

  const scenes = (data.lesson.dsl?.modules ?? []).flatMap((m: { scenes: SceneShape[] }) => m.scenes ?? []) as SceneShape[];
  const scene = scenes[Math.min(index, Math.max(scenes.length - 1, 0))];
  const slide = (scene?.content as { canvas?: Slide } | undefined)?.canvas;
  const done = data.lesson.progress.filter((p) => p.completed).length;

  const next = () => {
    db.setProgress(lessonId, scene.id, true).catch(() => {});
    setAnswer("");
    setVerdict(null);
    setIndex((i) => Math.min(i + 1, Math.max(scenes.length - 1, 0)));
  };

  return (
    <main className="relative flex-1 p-gutter-lg max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-gutter-lg items-start">
      {/* the teacher's stage — the owner's <TeacherSprite> mounts on this canvas */}
      <aside className="lg:min-h-[420px] flex flex-col justify-start items-center gap-gutter-sm">
        <TeacherSprite state={teacherState} size={176} className="w-44 h-44" />
        <div className="w-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm text-center">
          <p className="font-label text-label-sm">{teacher?.text ?? teacher?.type ?? "Ready when you are."}</p>
        </div>
        <span
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm"
          style={{ background: "var(--color-light-primary-container)", color: "var(--color-light-on-primary-container)" }}
        >
          {teacher ? teacher.type : "idle"}
        </span>
      </aside>

      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {index + 1}/{scenes.length} · {done} done
            </p>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">{scene.title}</h1>
          </div>
          <button className="chip" onClick={onExit}>
            Leave
          </button>
        </div>

        {/* scene rail */}
        <div className="flex gap-gutter-xs overflow-x-auto pb-1">
          {scenes.map((s, i) => (
            <button
              key={s.id}
              onClick={() => {
                setIndex(i);
                setAnswer("");
                setVerdict(null);
              }}
              className="shrink-0 rounded px-gutter-sm py-gutter-xs font-mono text-mono-sm"
              style={{
                background: i === index ? "var(--color-fox)" : "var(--color-light-surface-container)",
                color: i === index ? "#fff" : "var(--color-light-on-surface-variant)",
                border: "none",
                cursor: "pointer"
              }}
            >
              {i + 1}. {s.title.slice(0, 18)}
            </button>
          ))}
        </div>

        {/* the scene */}
        {scene.type === "quiz" ? (
          <QuizScene
            sceneId={scene.id}
            title={scene.title}
            question={(((scene.content as { questions?: never[] })?.questions ?? [])[0] as never) ?? { type: "text", question: "(question missing)", answer: "", options: [] }}
            path={scenes.map((s, i) => ({ label: `${i + 1}. ${s.title.slice(0, 20)}`, state: i < index ? "done" : i === index ? "active" : "todo" }) as const)}
            answer={answer}
            setAnswer={setAnswer}
            verdict={verdict}
            onGrade={() => {
              const q = ((scene.content as { questions?: never[] })?.questions ?? [])[0] as never;
              if (q) setVerdict(gradeQuestion(q, answer));
            }}
            onNext={next}
          />
        ) : (
          <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg">{scene.title}</h2>
            {slide ? (
              <div className="overflow-hidden rounded-md" style={{ background: "var(--color-light-surface-container-low)" }}>
                {/* the real slide, rendered by @openmaic/renderer (the owner's data) */}
                <SlideCanvas slide={slide} />
              </div>
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{scene.type} scene</p>
            )}
            <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {scene.actions?.length ?? 0} teaching actions · {scene.id}
            </p>
            <button className="self-start chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={next}>
              Next scene →
            </button>
          </div>
        )}

        <div className="flex justify-between">
          <button
            className="chip"
            onClick={() => {
              setIndex((i) => Math.max(0, i - 1));
              setAnswer("");
              setVerdict(null);
            }}
          >
            ← Back
          </button>
          <button className="chip" onClick={next}>
            Next →
          </button>
        </div>
      </section>
    </main>
  );
}

function QuizBody({
  scene,
  answer,
  setAnswer,
  verdict,
  onGrade,
  onNext
}: {
  scene: SceneShape;
  answer: string;
  setAnswer: (s: string) => void;
  verdict: { correct: boolean; review: boolean; explanation: string } | null;
  onGrade: () => void;
  onNext: () => void;
}) {
  const q = ((scene.content as { questions?: never[] })?.questions ?? [])[0] as
    | { type: string; question: string; options?: string[] }
    | undefined;
  if (!q) return <p className="font-mono text-mono-sm">(quiz content missing)</p>;
  return (
    <div className="flex flex-col gap-gutter-sm">
      <p className="font-body text-body-lg">{q.question}</p>
      {q.options?.length ? (
        <div className="grid gap-gutter-sm">
          {q.options.map((o, i) => {
            const letter = String.fromCharCode(65 + i);
            const picked = answer === letter;
            const show = verdict && picked;
            return (
              <button
                key={o}
                onClick={() => setAnswer(letter)}
                className="flex items-center gap-gutter-sm rounded p-gutter-sm text-left transition-colors duration-state-change"
                style={{
                  background: show ? (verdict.correct ? "var(--color-light-secondary-container)" : "var(--color-light-error-container)") : "var(--color-light-surface-container)",
                  border: `1px solid ${picked ? "var(--color-fox)" : "transparent"}`,
                  cursor: "pointer",
                  color: "inherit"
                }}
              >
                <span className="font-mono text-mono-sm">{letter}.</span>
                <span className="font-label text-label-lg">{o}</span>
                {show && <span className="ml-auto">{verdict.correct ? "✓" : "✗"}</span>}
              </button>
            );
          })}
        </div>
      ) : (
        <input
          className="rounded p-gutter-sm"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="your answer"
          style={{ background: "var(--color-light-surface-container)", border: "none", color: "inherit" }}
        />
      )}
      {!verdict ? (
        <button
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary self-start transition-transform duration-state-change active:scale-95 disabled:opacity-60"
          onClick={onGrade}
          disabled={!answer}
        >
          <span className="font-label text-label-lg">Submit answer</span>
        </button>
      ) : (
        <div
          className="rounded p-gutter-md"
          style={{
            background: verdict.correct ? "var(--color-light-secondary-container)" : "var(--color-light-error-container)",
            color: verdict.correct ? "var(--color-light-on-secondary-container)" : "var(--color-light-on-error-container)"
          }}
        >
          <p className="font-headline text-title-lg">
            {verdict.correct ? "Correct!" : verdict.review ? "Let's look at this one again" : "Not quite"}
          </p>
          {verdict.explanation && <p className="mt-1 font-body text-body-md">{verdict.explanation}</p>}
          <button className="mt-2 chip" onClick={onNext}>
            Next scene →
          </button>
        </div>
      )}
    </div>
  );
}