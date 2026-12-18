/**
 * Library — ported 1:1 from the owner's library mockup:
 * Continue Where You Left Off hero (with fox + typewriter bubble + progress bar),
 * segmented pill filter tabs, classroom cards grid with hover lift & action footer,
 * 3-step loop Empty State, and Live Toast.
 */
import { useState } from "react";
import { engine } from "../api/engine";
import { useAsync, useJob, useTeacherEvents } from "../hooks";
import { formatEtaShort } from "../lib/format";
import { TeacherSprite, TypewriterText, eventToState } from "../components/TeacherSprite";

/** A date that always renders something honest: a missing or unparseable
 *  timestamp used to print the literal string "Invalid Date" into the card. */
function shortDate(raw: string | undefined): string {
  if (!raw) return "—";
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

export function Library({
  onPlay,
  onNew,
  activeJobId,
  onOpenNow,
  onResumeBuild
}: {
  onPlay: (lessonId: string) => void;
  onNew: () => void;
  activeJobId?: string | null;
  onOpenNow?: () => void;
  /** resume a classroom whose outline was planned but whose build never finished */
  onResumeBuild?: (outlineId: string) => void;
}) {
  const { data: lessons, loading, error } = useAsync(() => engine.lessons(), []);
  const { job } = useJob(activeJobId ?? null);
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const [filter, setFilter] = useState<"all" | "active" | "done">("all");
  const [toastDismissed, setToastDismissed] = useState(false);

  const ready = (lessons ?? []).filter((l) => l.state !== "planned");
  const planned = (lessons ?? []).filter((l) => l.state === "planned");
  const activeCount = ready.filter((l) => l.sceneCount === 0 || l.completedScenes < l.sceneCount).length;
  const doneCount = ready.filter((l) => l.sceneCount > 0 && l.completedScenes >= l.sceneCount).length;

  const rows = ready.filter((l) =>
    filter === "all"
      ? true
      : filter === "active"
        ? l.sceneCount === 0 || l.completedScenes < l.sceneCount
        : l.sceneCount > 0 && l.completedScenes >= l.sceneCount
  );

  const latest = ready[0];
  const latestProgress =
    latest && latest.sceneCount > 0 ? Math.min(100, Math.round((latest.completedScenes / latest.sceneCount) * 100)) : 0;
  const latestDone = latest ? Math.min(latest.completedScenes, latest.sceneCount) : 0;

  const bubbleText = teacher?.text
    ? `“${teacher.text}”`
    : latest
      ? `“Pick up at Scene ${Math.min(latestDone + 1, Math.max(latest.sceneCount, 1))}!”`
      : "“Ready when you are!”";

  const showEmpty = !loading && (ready.length === 0 && planned.length === 0);

  return (
    <main className="flex-1 p-gutter-lg pb-24 max-w-6xl mx-auto w-full flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Your Classrooms</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Pick up a lesson with your fox teacher or start a new room from any material.
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onNew}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              add_circle
            </span>
            <span className="font-label text-label-lg">New Classroom</span>
          </button>
        </div>
      </div>

      {loading && <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Loading your classrooms…</p>}
      {error && <p className="font-body text-body-md text-light-error dark:text-dark-error">{error}</p>}

      {/* Classrooms that were planned but never finished building (engine was
          interrupted mid-generation) — recoverable from the stored outline */}
      {!loading && planned.length > 0 && (
        <section
          aria-label="Classrooms that never finished building"
          className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-tertiary dark:border-dark-tertiary p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Unfinished classrooms
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">
                These have a full saved lesson plan but their modules were never built — the engine stopped partway. Resume and the fox picks up exactly where it left off.
              </p>
            </div>
            <span className="font-mono text-mono-sm text-light-tertiary dark:text-dark-tertiary tabular-nums">{planned.length} to resume</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            {planned.map((l) => (
              <article
                key={l.id}
                className="h-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-sm flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="px-gutter-sm py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-sm">
                      Never built
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {l.moduleCount} modules planned
                    </span>
                  </div>
                  <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface line-clamp-1">{l.title}</h3>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                    {l.description || "The lesson plan is saved — only the modules are missing."}
                  </p>
                </div>
                <footer className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {shortDate(l.createdAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onResumeBuild?.(l.id)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary transition-transform duration-state-change active:scale-95"
                  >
                    <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                      play_arrow
                    </span>
                    <span className="font-label text-label-lg">Resume build</span>
                  </button>
                </footer>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Populated View */}
      {!loading && !showEmpty && (
        <div className="flex flex-col gap-gutter-lg">
          {/* Continue Where You Left Off Hero */}
          {latest && (
            <section
              aria-label="Continue where you left off"
              className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm grid grid-cols-1 lg:grid-cols-[160px_1fr_auto] gap-gutter-lg items-center"
            >
              <div className="w-44 flex flex-col items-center gap-gutter-xs shrink-0 mx-auto lg:mx-0">
                <TeacherSprite state={teacherState === "idle" ? "pointing" : teacherState} loop size={144} className="w-36 h-36" />
                <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center">
                  <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                    <TypewriterText text={bubbleText} speedMs={24} />
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
                    Continue Where You Left Off
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    Scene {Math.min(latestDone + 1, Math.max(latest.sceneCount, 1))} of {latest.sceneCount}
                  </span>
                </div>

                {/* Clamped like the description: an unclamped long title overflowed the card
                    and ran underneath the CTA button. */}
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                  {latest.title || "Untitled classroom"}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose line-clamp-2">
                  {latest.description || "“Ready when you are! Pick up right where you paused.”"}
                </p>

                {/* Progress Bar */}
                <div className="flex items-center gap-gutter-md pt-gutter-xs">
                  <div className="flex-1 h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                    <div
                      className="h-full rounded-full bg-light-secondary dark:bg-dark-secondary transition-all duration-slide-enter"
                      style={{ width: `${latestProgress}%` }}
                    />
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {latestProgress}% · {latestDone}/{latest.sceneCount} scenes
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm items-end">
                <button
                  type="button"
                  onClick={() => onPlay(latest.id)}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
                >
                  <span
                    className="material-symbols-outlined text-title-lg"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    play_arrow
                  </span>
                  <span className="font-label text-label-lg">{latestProgress > 0 ? "Resume Class" : "Start Class"}</span>
                </button>
                {/* The same formatter the rest of the app uses: raw minutes printed
                    "~376 min remaining" where every other surface says "~6 h 16 min". */}
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {formatEtaShort(Math.max((latest.sceneCount - latest.completedScenes) * 2 * 60, 120))} remaining
                </span>
              </div>
            </section>
          )}

          {/* Filter Tabs + Grid */}
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              {/* A group of independent toggle buttons, NOT a tablist: there is no
                  tabpanel, no aria-controls and no arrow-key handling, so
                  announcing "tab, 1 of 3" promised navigation that does not
                  exist. aria-pressed on plain buttons is the honest mapping. */}
              <div
                role="group"
                aria-label="Filter classrooms"
                className="inline-flex p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant gap-gutter-xs"
              >
                {(
                  [
                    { id: "all", label: `All Rooms (${ready.length})` },
                    { id: "active", label: `In Progress (${activeCount})` },
                    { id: "done", label: `Completed (${doneCount})` }
                  ] as const
                ).map((t) => {
                  const active = filter === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(t.id)}
                      className={`px-gutter-md py-gutter-xs rounded transition-colors duration-state-change ${
                        active
                          ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm"
                          : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                      }`}
                    >
                      <span className="font-label text-label-lg">{t.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Sorted by recently studied
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md items-stretch">
              {rows.map((l) => {
                const pct = l.sceneCount > 0 ? Math.round((l.completedScenes / l.sceneCount) * 100) : 0;
                const done = l.sceneCount > 0 && l.completedScenes >= l.sceneCount;
                return (
                  <article
                    key={l.id}
                    className="classroom-card h-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-sm flex flex-col justify-between gap-gutter-md hover:border-light-primary dark:hover:border-dark-primary"
                  >
                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
                          {done ? "Completed" : l.completedScenes > 0 ? "In Progress" : "Ready"}
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {l.sceneCount} scenes
                        </span>
                      </div>
                      <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface line-clamp-1">
                        {l.title}
                      </h3>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                        {l.description || "Interactive slides, video clips, and live understanding checks."}
                      </p>
                    </div>

                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {pct}% complete
                        </span>
                        {l.warnings > 0 ? (
                          <span className="font-mono text-mono-sm text-light-tertiary dark:text-dark-tertiary tabular-nums">
                            {l.warnings} note{l.warnings > 1 ? "s" : ""}
                          </span>
                        ) : (
                          <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary tabular-nums">
                            {l.completedScenes}/{l.sceneCount} done
                          </span>
                        )}
                      </div>
                      <div className="h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                        <div
                          className="h-full rounded-full bg-light-secondary dark:bg-dark-secondary"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <footer className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
                        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {shortDate(l.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onPlay(l.id)}
                          className={`px-gutter-md py-gutter-xs rounded transition-transform duration-state-change active:scale-95 ${
                            done
                              ? "bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                              : "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container"
                          }`}
                        >
                          <span className="font-label text-label-lg">{done ? "Review" : "Continue"}</span>
                        </button>
                      </footer>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Empty State (Teaches the 3-step loop) */}
      {showEmpty && (
        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-lg panel-enter">
          <div className="w-32 h-32 mx-auto flex items-center justify-center">
            <TeacherSprite state="idle" loop size={128} className="w-32 h-32" />
          </div>
          <div className="max-w-md mx-auto flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Your classroom is ready for its first topic
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Drop a PDF, paste a YouTube link, or name a topic—your fox teacher will turn it into interactive slides and live quizzes.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md w-full max-w-2xl mx-auto text-left">
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary mb-gutter-xs" aria-hidden="true">
                upload_file
              </span>
              <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">1. Add Material</h3>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Files, YouTube links, URLs, or topic search.
              </p>
            </div>
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <span className="material-symbols-outlined text-title-lg text-light-secondary dark:text-dark-secondary mb-gutter-xs" aria-hidden="true">
                map
              </span>
              <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">2. Tweak Plan</h3>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Reorder or skip modules before class starts.
              </p>
            </div>
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <span className="material-symbols-outlined text-title-lg text-light-tertiary dark:text-dark-tertiary mb-gutter-xs" aria-hidden="true">
                quiz
              </span>
              <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">3. Study Live</h3>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Interactive slides, video segments, and instant checks.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNew}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              add_circle
            </span>
            <span className="font-label text-label-lg">Create First Classroom</span>
          </button>
        </section>
      )}

      {/* Live Background Toast when a job is active */}
      {!toastDismissed && job && (
        <div className="toast-enter fixed bottom-6 right-6 z-40 max-w-sm rounded-md bg-light-inverse-surface dark:bg-dark-surface-container-highest text-light-inverse-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm shadow-lg flex items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-title-lg text-light-inverse-primary dark:text-dark-secondary" aria-hidden="true">
            {job.done ? "check_circle" : "bolt"}
          </span>
          <button type="button" onClick={onOpenNow} className="flex-1 text-left">
            <p className="font-label text-label-lg">
              {job.done ? "Classroom modules ready!" : `${job.modulesReady}/${job.modulesTotal} modules built while you study`}
            </p>
            <p className="font-body text-body-md opacity-85">{job.message}</p>
          </button>
          <button
            type="button"
            onClick={() => setToastDismissed(true)}
            aria-label="Dismiss notification"
            className="w-7 h-7 rounded-sm inline-flex items-center justify-center hover:opacity-75 transition-opacity"
          >
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}
    </main>
  );
}
