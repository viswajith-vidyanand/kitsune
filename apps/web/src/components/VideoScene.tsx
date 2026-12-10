/**
 * VideoScene — ported from the owner's video_scene mockup: the module path with
 * the video step active and the quiz locked, the 16:9 player with transcript
 * strip, teacher commentary before/after, and the check-for-understanding gate.
 */
export function VideoScene({
  title,
  clipTitle,
  startSec,
  durationSec,
  transcript,
  teacherComment,
  path,
  onWatchDone,
  watched
}: {
  title: string;
  clipTitle: string;
  startSec: number;
  durationSec: number;
  transcript: string;
  teacherComment: string;
  path: { label: string; state: "done" | "active" | "todo" | "locked" }[];
  onWatchDone: () => void;
  watched: boolean;
}) {
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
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
                  background: s.state === "done" ? "var(--color-light-secondary-container)" : s.state === "active" ? "var(--color-fox)" : "var(--color-light-surface-container)",
                  color: s.state === "done" ? "var(--color-light-on-secondary-container)" : s.state === "active" ? "#fff" : "var(--color-light-on-surface-variant)",
                  opacity: s.state === "locked" ? 0.55 : 1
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
      </nav>

      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Watch with the teacher</span>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">{title}</h1>
          </div>
        </div>

        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {teacherComment}
        </p>

        <div className="rounded-lg overflow-hidden" style={{ background: "#0a0705", aspectRatio: "16 / 9" }}>
          <div className="flex h-full items-center justify-center">
            <p className="font-mono text-mono-sm" style={{ color: "rgba(255,255,255,.6)" }}>
              {clipTitle} · {mmss(startSec)}–{mmss(startSec + durationSec)}
            </p>
          </div>
        </div>

        <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
          <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">Transcript</p>
          <p className="font-body text-body-md max-h-24 overflow-auto">{transcript.slice(0, 600) || "(no transcript captured for this clip)"}</p>
        </div>

        <button
          className="self-start inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change active:scale-95 disabled:opacity-60"
          onClick={onWatchDone}
          disabled={watched}
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            {watched ? "check" : "play_arrow"}
          </span>
          <span className="font-label text-label-lg">{watched ? "Watched — quiz unlocked" : "I watched it — unlock the quiz"}</span>
        </button>
      </section>
    </main>
  );
}