/**
 * ModulePreparing — ported from the owner's module_preparing mockup: the
 * "easel / workbench" card with the fox + bubble and a live ETA pill.
 * Shown from Now when a module is mid-build.
 */
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { formatEtaShort } from "../lib/format";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";

export function ModulePreparing({
  moduleIndex,
  moduleTitle,
  onBack
}: {
  moduleIndex: number;
  moduleTitle: string;
  onBack: () => void;
}) {
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const probe = useAsync(() => engine.cachedProbe().catch(() => ({ cached: null, tokensPerScene: 2500 })), []);
  const eta = probe.data?.cached?.tokPerSec ? formatEtaShort(Math.round((4 * 2500) / probe.data.cached.tokPerSec)) : null;

  return (
    <main className="flex-1 p-gutter-lg max-w-4xl mx-auto w-full flex flex-col justify-center gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <button onClick={onBack} className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
          <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
            arrow_back
          </span>
          <span className="font-label text-label-lg">Back to Library</span>
        </button>
        <span className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container tabular-nums">
          Building Module {moduleIndex + 1} — {eta ? `${eta} ETA` : "measuring…"}
        </span>
      </div>

      <section
        aria-label="Module workbench"
        className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm grid grid-cols-1 md:grid-cols-[200px_1fr] gap-gutter-xl items-center"
      >
        <div className="flex flex-col items-center gap-gutter-sm">
          <TeacherSprite state={teacherState} size={144} className="w-36 h-36" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
            <p className="font-label text-label-sm">{teacher?.text ?? "Still building this one — the others are on the easel."}</p>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-md">
          <div>
            <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Still Being Built on the Easel</span>
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Module {moduleIndex + 1}: {moduleTitle}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              The teacher writes each scene, checks the questions, and sets the pacing. You'll get a nudge the moment it's ready.
            </p>
          </div>

          <div className="h-2 w-full rounded-full" style={{ background: "var(--color-light-surface-container-highest)" }}>
            <div className="h-2 rounded-full transition-[width] duration-slide ease-slide" style={{ width: "66%", background: "var(--color-fox)" }} />
          </div>

          <div className="flex flex-wrap gap-gutter-sm">
            {["Writing scenes", "Checking questions", "Setting pacing"].map((s) => (
              <span key={s} className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {s}
              </span>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}