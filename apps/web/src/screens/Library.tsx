/** Library — ported from the owner's library_home mockup, live data wired. */
import { useState } from "react";
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";

export function Library({ onPlay, onNew }: { onPlay: (lessonId: string) => void; onNew: () => void }) {
  const { data: lessons, loading, error } = useAsync(() => engine.lessons(), []);
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const [filter, setFilter] = useState<"all" | "active" | "done">("all");

  const rows = (lessons ?? []).filter((l) =>
    filter === "all" ? true : filter === "active" ? l.completedScenes < l.sceneCount : l.sceneCount > 0 && l.completedScenes >= l.sceneCount
  );

  const latest = rows?.[0];
  const latestProgress = latest && latest.sceneCount > 0 ? Math.round((latest.completedScenes / latest.sceneCount) * 100) : 0;

  return (
    <main className="flex-1 p-gutter-lg pb-24 max-w-6xl mx-auto w-full flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Your Classrooms</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Pick up a lesson with your fox teacher or start a new room from any material.
          </p>
        </div>
        <button
          onClick={onNew}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            add_circle
          </span>
          <span className="font-label text-label-lg">New Classroom</span>
        </button>
      </div>

      {/* filter tabs (their design-v2 library) */}
      <div className="flex flex-wrap gap-gutter-xs" role="tablist" aria-label="Filter classrooms">
        {(["all", "active", "done"] as const).map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className="px-gutter-md py-gutter-xs rounded font-label text-label-sm transition-colors duration-state-change"
            style={{
              background: filter === f ? "var(--color-fox)" : "var(--color-light-surface-container-lowest)",
              color: filter === f ? "#fff" : "var(--color-light-on-surface-variant)",
              border: "1px solid var(--color-light-outline-variant)"
            }}
          >
            {f === "all" ? "All" : f === "active" ? "In progress" : "Completed"}
          </button>
        ))}
      </div>

      {loading && <p className="font-mono text-mono-sm">loading…</p>}
      {error && <p className="text-body-md" style={{ color: "var(--color-dark-error)" }}>{error}</p>}

      {!loading && (!lessons || lessons.length === 0) && (
        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col items-center gap-gutter-sm text-center">
          <TeacherSprite state={teacherState} size={144} className="w-36 h-36" />
          <p className="font-headline text-title-lg">The room is quiet</p>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            Drop a PDF, a YouTube link, or just tell the teacher what you want to learn — Module 1 begins while the rest build.
          </p>
          <button onClick={onNew} className="mt-2 chip">
            Add your first material
          </button>
        </section>
      )}

      {latest && (
        <section
          aria-label="Continue where you left off"
          className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm grid grid-cols-1 lg:grid-cols-[160px_1fr_auto] gap-gutter-lg items-center"
        >
          {/* TeacherSprite mounts here (owner port); the canvas is its stage */}
          <div className="w-44 flex flex-col items-center gap-gutter-xs shrink-0">
            <TeacherSprite state={teacherState} size={144} className="w-36 h-36" />
            <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-center">
              <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                {teacher?.text ?? "Ready when you are."}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
                {latestProgress > 0 ? `${latestProgress}% through` : "Not started"}
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {latest.sceneCount} scenes · {latest.completedScenes} done
              </span>
            </div>
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{latest.title}</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
              {latest.description}
            </p>
          </div>

          <button
            onClick={() => onPlay(latest.id)}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95 justify-self-center lg:justify-self-end"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              play_arrow
            </span>
            <span className="font-label text-label-lg">{latestProgress > 0 ? "Continue" : "Start class"}</span>
          </button>
        </section>
      )}

      {rows.length > 1 && (
        <section className="flex flex-col gap-gutter-md">
          <h2 className="font-headline text-title-lg">All classrooms</h2>
          <div className="grid gap-gutter-md" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
            {rows.slice(1).map((l) => (
              <button
                key={l.id}
                onClick={() => onPlay(l.id)}
                className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-sm text-left transition-transform duration-state-change ease-state-change hover:-translate-y-0.5 active:scale-95"
              >
                <p className="font-headline text-title-lg line-clamp-1">{l.title}</p>
                <p className="mt-1 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                  {l.description}
                </p>
                <div className="mt-3 flex items-center gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {l.sceneCount} scenes
                  </span>
                  {l.completedScenes > 0 && (
                    <span className="font-mono text-mono-sm" style={{ color: "var(--color-sage)" }}>
                      {l.completedScenes}/{l.sceneCount}
                    </span>
                  )}
                  {l.warnings > 0 && (
                    <span className="font-mono text-mono-sm" style={{ color: "var(--color-honey)" }}>
                      {l.warnings} scene issue{l.warnings > 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}