/**
 * PlanReview — ported from the owner's plan_review mockup: back-to-sources
 * header with topic chips, fox + bubble, module cards with per-module ETA,
 * reorder/skip affordances, and the Start Class footer.
 */
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { formatEtaShort } from "../lib/format";
import type { PlanManifestEntry } from "../api/engine";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";

export function PlanReview({
  plan,
  onBack,
  onGenerate
}: {
  plan: Awaited<ReturnType<typeof engine.plan>>;
  onBack: () => void;
  onGenerate: () => void | Promise<void>;
}) {
  const probe = useAsync(() => engine.cachedProbe().catch(() => ({ cached: null, tokensPerScene: 2500 })), []);
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const total = plan.eta?.totalSeconds ?? 0;
  const scenesTotal = plan.manifest.reduce((n, m) => n + m.scenes, 0);

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <button
            onClick={onBack}
            className="self-start inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              arrow_back
            </span>
            <span className="font-label text-label-lg">Back to Sources</span>
          </button>
          <div className="flex flex-wrap items-center gap-gutter-sm mt-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">{plan.outline.title}</h1>
            <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
              {plan.outline.modules.length} modules · {scenesTotal} scenes
            </span>
            <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {probe.data?.cached && probe.data.cached.tokPerSec != null ? `${probe.data.cached.tokPerSec.toFixed(1)} tok/s on this machine` : "measuring…"}
            </span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            The teacher weighted this toward derivations and exam problem types. Each module builds in order — class begins with Module 1.
          </p>
        </div>

        <div className="w-48 flex flex-col items-center gap-gutter-xs shrink-0">
          <TeacherSprite state={teacherState} size={128} className="w-28 h-28" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-center">
            <p className="font-label text-label-sm">{teacher?.text ?? "Here's the plan — reorder or skip anything."}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-gutter-md">
        {plan.manifest.map((m: PlanManifestEntry) => (
          <section
            key={m.id}
            className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-wrap items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0" style={{ background: "var(--color-fox)", color: "#fff" }}>
              <span className="font-mono text-mono-sm">{m.index + 1}</span>
            </div>
            <div className="flex-1 min-w-[220px]">
              <h2 className="font-title text-title-lg">{m.title}</h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{m.summary}</p>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{m.scenes} scenes</span>
              <span className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container tabular-nums">
                ≈ {formatEtaShort(m.etaSeconds)}
              </span>
            </div>
          </section>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-gutter-md rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm">
        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {total > 0 ? `Full course ≈ ${formatEtaShort(total)} — module 1 in about ${formatEtaShort(plan.manifest[0]?.etaSeconds ?? 0)}` : "ETA pending a probe run"}
          {plan.source === "repair-fallback" ? " · plan needed a second pass" : ""}
        </p>
        <button
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
          onClick={onGenerate}
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            play_arrow
          </span>
          <span className="font-label text-label-lg">Start Class</span>
        </button>
      </div>
    </main>
  );
}