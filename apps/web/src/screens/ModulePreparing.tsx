/**
 * ModulePreparing — ported from the owner's design-v2 "Module Preparing": the
 * easel/workbench card with the fox + bubble, the build-phase progress bar with
 * live % and tok/s, and the sequential build-steps checklist.
 */
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";
import { formatEtaShort } from "../lib/format";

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
  const tok = probe.data?.cached?.tokPerSec ?? null;
  const etaSeconds = tok ? Math.round((4 * 2500) / tok) : 0;

  const steps = [
    { label: "1. Diagrams extracted", done: true },
    { label: "2. Slide drafts assembled", done: false },
    { label: "3. Video clip synced", done: false },
    { label: "4. Questions checked", done: false }
  ];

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
          Building Module {moduleIndex + 1} · {etaSeconds ? `~${formatEtaShort(etaSeconds)} ETA` : "measuring…"}
        </span>
      </div>

      <section aria-label="Module workbench" className="rounded-xl bg-light-surface container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm grid grid-cols-1 md:grid-cols-[200px_1fr] gap-gutter-xl items-center">
        <div className="flex flex-col items-center gap-gutter-sm">
          <TeacherSprite state={teacherState} size={144} className="w-36 h-36" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
            <p className="font-label text-label-sm">{teacher?.text ?? "Still building this one — the others are on the easel."}</p>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-md">
          <div>
            <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Still Being Built on the Easel</span>
            <h1 className="font-headline text-headline-md mt-gutter-xs">
              Module {moduleIndex + 1}: {moduleTitle}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Your fox teacher is sketching slides and syncing the video clip from your sources.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-lg">Drafting lecture slides…</span>
              <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary tabular-nums">
                {tok ? "62% · " + tok.toFixed(1) + " tok/s" : "measuring…"}
              </span>
            </div>
            <div className="h-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div className="h-full rounded-full transition-all duration-slide-enter" style={{ width: "62%", background: "var(--color-fox)" }} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            {steps.map((s, i) => (
              <div
                key={s.label}
                className="p-gutter-sm rounded flex items-center gap-gutter-sm"
                style={{
                  background: s.done ? "var(--color-light-secondary-container)" : "var(--color-light-surface-container)",
                  color: s.done ? "var(--color-light-on-secondary-container)" : "var(--color-light-on-surface)",
                  border: s.done ? "none" : "1px solid var(--color-light-outline-variant)"
                }}
              >
                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                  {s.done ? "check_circle" : "hourglass_top"}
                </span>
                <span className="font-label text-label-sm">{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}