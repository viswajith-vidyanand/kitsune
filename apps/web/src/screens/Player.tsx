/**
 * Player — the classroom (BUILD.md port #9/#10). Scene-by-scene with
 * deterministic quiz grading, progress write-back, and the teacher-event
 * subscription your <TeacherSprite> will consume (port #3 of ui-spec §13).
 */
import { useState } from "react";
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { gradeQuestion } from "../lib/format";
import { inTauri, db } from "../api/db";

interface SceneShape {
  id: string;
  type: string;
  title: string;
  content?: { questions?: unknown[] };
}

export function Player({ lessonId }: { lessonId: string }) {
  const { data, loading, error } = useAsync(() => engine.lesson(lessonId), [lessonId]);
  const teacher = useTeacherEvents();
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [verdict, setVerdict] = useState<{ correct: boolean; review: boolean; explanation: string } | null>(null);

  if (loading) return <p className="p-8 gauge">opening the classroom…</p>;
  if (error || !data) return <p className="p-8" style={{ color: "var(--color-dark-error)" }}>{error ?? "lesson not found"}</p>;

  const scenes = (data.lesson.dsl?.modules ?? []).flatMap(
    (m: { scenes: SceneShape[] }) => m.scenes ?? []
  ) as SceneShape[];
  const scene = scenes[Math.min(index, scenes.length - 1)];
  const done = data.lesson.progress.filter((p) => p.completed).length;

  const advance = () => {
    db.setProgress(lessonId, scene.id, true).catch(() => {});
    setAnswer("");
    setVerdict(null);
    setIndex((i) => Math.min(i + 1, scenes.length - 1));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b p-3" style={{ borderColor: "var(--color-dark-outline-variant)" }}>
        <span className="font-display text-[14px]">{data.lesson.title}</span>
        <span className="gauge text-[11px]">
          {index + 1}/{scenes.length} · {done} done
        </span>
      </div>

      <div className="flex flex-1 gap-4 p-6">
        {/* the stage: the teacher's side (your ported <TeacherSprite> mounts here) */}
        <div className="flex w-[280px] shrink-0 flex-col items-center justify-end">
          <div
            className="w-36 h-36 rounded-[12px]"
            style={{ background: "var(--color-dark-surface-container)", border: "1px solid var(--color-dark-outline-variant)" }}
          >
            {/* TeacherSprite port lands here — events below are its drivers */}
          </div>
          <span className="chip mt-3" style={{ background: "var(--color-dark-primary-container)", color: "var(--color-dark-on-primary-container)" }}>
            {teacher ? teacher.type : "idle"}
          </span>
        </div>

        {/* the scene */}
        <div className="flex-1">
          {scene.type === "quiz" ? (
            <div className="card p-5">
              <p className="font-display text-[15px]">{scene.title}</p>
              <QuizBody
                scene={scene}
                answer={answer}
                setAnswer={setAnswer}
                verdict={verdict}
                onGrade={() => {
                  const q = ((scene.content as { questions?: never[] })?.questions ?? [])[0] as never;
                  if (q) setVerdict(gradeQuestion(q, answer));
                }}
                onNext={advance}
              />
            </div>
          ) : (
            <div className="card p-5">
              <p className="font-display text-[15px]">{scene.title}</p>
              <p className="mt-2 text-[13px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>
                {scene.type === "slide" ? "Slide scene — renders via @openmaic/renderer in the port." : `${scene.type} scene.`}
              </p>
              <p className="mt-3 text-[12px] gauge" style={{ color: "var(--color-dark-on-surface-variant)" }}>
                {inTauri() ? "native" : "browser"} · actions: {(scene as unknown as { actions?: unknown[] }).actions?.length ?? 0}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between border-t p-3" style={{ borderColor: "var(--color-dark-outline-variant)" }}>
        <button className="chip" onClick={() => setIndex((i) => Math.max(0, i - 1))}>← Back</button>
        <div className="flex gap-1">
          {scenes.map((s, i) => (
            <span key={s.id} className="h-1.5 w-6 rounded-full" style={{ background: i <= index ? "var(--color-fox)" : "var(--color-dark-surface-container-highest)" }} />
          ))}
        </div>
        <button className="chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={advance}>
          Next →
        </button>
      </div>
    </div>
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
  if (!q) return <p className="mt-2 text-[12px]">(quiz content missing)</p>;
  return (
    <div className="mt-3">
      <p>{q.question}</p>
      {q.options?.length ? (
        <div className="mt-3 grid gap-2">
          {q.options.map((o, i) => (
            <button
              key={o}
              className="chip text-left"
              style={{
                borderColor: verdict && answer === String.fromCharCode(65 + i) ? "var(--color-fox)" : "var(--color-dark-outline-variant)"
              }}
              onClick={() => setAnswer(String.fromCharCode(65 + i))}
            >
              {String.fromCharCode(65 + i)}. {o}
              {verdict && answer === String.fromCharCode(65 + i) && (verdict.correct ? " ✓" : " ✗")}
            </button>
          ))}
        </div>
      ) : (
        <input className="mt-3 w-full rounded-[8px] p-2" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="your answer" style={{ background: "var(--color-dark-surface-container-high)", border: "none", color: "inherit" }} />
      )}
      {!verdict ? (
        <button className="mt-3 chip" style={{ background: "var(--color-sage)", color: "#fff", border: "none" }} onClick={onGrade} disabled={!answer}>
          Submit answer
        </button>
      ) : (
        <div className="mt-3 rounded-[8px] p-3" style={{ background: verdict.correct ? "var(--color-dark-secondary-container)" : "var(--color-dark-error-container)", color: "var(--color-dark-on-surface)" }}>
          <p className="font-display">
            {verdict.correct ? "Correct!" : verdict.review ? "Let's look at this one again" : "Not quite"}
          </p>
          {verdict.explanation && <p className="mt-1 text-[13px]">{verdict.explanation}</p>}
          <button className="mt-2 chip" onClick={onNext}>Next scene →</button>
        </div>
      )}
    </div>
  );
}