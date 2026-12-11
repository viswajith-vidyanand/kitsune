/**
 * VideoScene — ported from the owner's design-v2 "Video Scene": the sequential
 * path with the quiz locked until watched, the 16:9 video stage with the
 * segment timestamp, and the synced transcript panel (320px) beside it.
 */
import { TeacherSprite, eventToState } from "./TeacherSprite";
import { useTeacherEvents } from "../hooks";

interface PathStep { label: string; state: "done" | "active" | "todo" | "locked" }

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function VideoScene({
  title,
  clipTitle,
  startSec,
  durationSec,
  transcript,
  teacherComment,
  path,
  watched,
  onWatchDone
}: {
  title: string;
  clipTitle: string;
  startSec: number;
  durationSec: number;
  transcript: string;
  teacherComment: string;
  path: PathStep[];
  watched: boolean;
  onWatchDone: () => void;
}) {
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  return (
    <main className="flex-1 p-gutter-lg max-w-6xl mx-auto w-full flex flex-col gap-gutter-lg">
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
                  background: s.state === "done" ? "var(--color-light-secondary-container)" : s.state === "active" ? "var(--color-fox)" : "var(--color-light-surface-container-high)",
                  color: s.state === "done" ? "var(--color-light-on-secondary-container)" : s.state === "active" ? "#fff" : "var(--color-light-on-surface-variant)"
                }}
              >
                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                  {s.state === "done" ? "check_circle" : s.state === "active" ? "smart_display" : "lock"}
                </span>
                {s.label}
              </span>
            </div>
          ))}
        </div>
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          Segment {mmss(startSec)} – {mmss(startSec + durationSec)}
        </span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-gutter-lg">
        <div className="flex flex-col gap-gutter-md">
          <section aria-label="Video segment" className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-sm flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Watch with the teacher</span>
                <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{title}</h1>
              </div>
              <TeacherSprite state={teacherState} size={112} className="w-28 h-28" />
            </div>

            <div className="rounded-lg overflow-hidden" style={{ background: "#0a0705", aspectRatio: "16 / 9" }}>
              <div className="flex h-full items-center justify-center">
                <p className="font-mono text-mono-sm" style={{ color: "rgba(255,255,255,.6)" }}>{clipTitle}</p>
              </div>
            </div>

            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{teacherComment}</p>

            <button
              className="self-start inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change active:scale-95 disabled:opacity-60"
              onClick={onWatchDone}
              disabled={watched}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">{watched ? "check" : "play_arrow"}</span>
              <span className="font-label text-label-lg">{watched ? "Watched — quiz unlocked" : "I watched it — unlock the quiz"}</span>
            </button>
          </section>
        </div>

        {/* synced transcript */}
        <aside aria-label="Transcript" className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-sm flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Live Transcript</span>
            <span className="material-symbols-outlined text-label-lg text-light-secondary dark:text-dark-secondary" aria-hidden="true">
              graphic_eq
            </span>
          </div>
          <div className="flex flex-col gap-gutter-xs max-h-[420px] overflow-auto">
            {transcript ? (
              transcript
                .split(/(?<=[.!?])\s+/)
                .slice(0, 60)
                .map((line, i) => (
                  <p key={i} className="font-body text-body-md text-light-on-surface-variant dark:text-dark on-surface-variant">
                    <span className="font-mono text-mono-sm mr-gutter-xs" style={{ color: "var(--color-honey)" }}>
                      {mmss(startSec + i * Math.max(durationSec / 60, 1))}
                    </span>
                    {line}
                  </p>
                ))
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">(no transcript captured for this clip)</p>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}