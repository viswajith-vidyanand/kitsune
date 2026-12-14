/**
 * PlanReview — ported 1:1 from the owner's plan mockup:
 * Back to Sources header + Fox & bubble → Plan Overview Bar (live module/scene/ETA
 * counts + Begin Class) → Interactive Module Map (reorder up/down, Tweak drawer,
 * Skip/Include toggle, scene-type sequence strip).
 */
import { useState } from "react";
import { engine, type PlanResponse } from "../api/engine";
import { useAsync } from "../hooks";
import { formatEtaShort } from "../lib/format";
import { TeacherSprite, TypewriterText, type FoxState } from "../components/TeacherSprite";

type OutlineModule = PlanResponse["outline"]["modules"][number] & {
  _skipped?: boolean;
  _etaSec: number;
  _notes?: string[];
};

const SCENE_LABEL: Record<string, string> = {
  slide: "Slide Deck",
  video: "Video",
  quiz: "Quiz",
  interactive: "Interactive Lab"
};

export function PlanReview({
  plan,
  onBack,
  onGenerate
}: {
  plan: PlanResponse;
  onBack: () => void;
  onGenerate: (updatedOutline: PlanResponse["outline"]) => void | Promise<void>;
}) {
  const probe = useAsync(() => engine.cachedProbe().catch(() => ({ cached: null, tokensPerScene: 2500 })), []);
  const [modules, setModules] = useState<OutlineModule[]>(() =>
    plan.outline.modules.map((m, i) => ({
      ...m,
      _etaSec: plan.manifest[i]?.etaSeconds ?? 0,
      _notes: []
    }))
  );
  const [openDrawer, setOpenDrawer] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [foxLine, setFoxLine] = useState("“Reorder, tweak, or skip any module before we begin.”");
  const [foxMood, setFoxMood] = useState<FoxState>("thinking");

  const activeModules = modules.filter((m) => !m._skipped);
  const activeScenes = activeModules.reduce((n, m) => n + (m.scenes?.length ?? 0), 0);
  const totalEta = activeModules.reduce((n, m) => n + m._etaSec, 0);

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= modules.length) return;
    setModules((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item!);
      return next;
    });
    setFoxMood("pointing");
    setFoxLine("“Updated module sequence!”");
  };

  const toggleSkip = (id: string) => {
    setModules((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const skipped = !m._skipped;
        setFoxMood(skipped ? "idle" : "happy");
        setFoxLine(skipped ? "“Skipped for now—you can re-add anytime.”" : "“Added that module back in.”");
        return { ...m, _skipped: skipped };
      })
    );
  };

  const addTweak = (id: string, chip: string) => {
    setModules((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const notes = m._notes ?? [];
        const has = notes.includes(chip);
        return { ...m, _notes: has ? notes.filter((n) => n !== chip) : [...notes, chip] };
      })
    );
    setFoxMood("happy");
    setFoxLine(`“Noted: ${chip.toLowerCase()}!”`);
  };

  const beginClass = async () => {
    if (activeModules.length === 0 || starting) return;
    setStarting(true);
    try {
      const updatedOutline: PlanResponse["outline"] = {
        ...plan.outline,
        modules: activeModules.map(({ _skipped, _etaSec, _notes, ...m }) => ({
          ...m,
          summary: _notes?.length ? `${m.summary} (${_notes.join(", ")})` : m.summary
        }))
      };
      await onGenerate(updatedOutline);
    } finally {
      setStarting(false);
    }
  };

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg pb-16">
      {/* Contextual Sub-Header */}
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs flex-1 min-w-64">
          <button
            type="button"
            onClick={onBack}
            className="self-start inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              arrow_back
            </span>
            <span className="font-label text-label-lg">Back to Sources</span>
          </button>
          <div className="flex flex-wrap items-center gap-gutter-sm mt-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {plan.outline.title}
            </h1>
            <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
              {plan.source}
            </span>
            <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {probe.data?.cached?.tokPerSec != null
                ? `${probe.data.cached.tokPerSec.toFixed(1)} tok/s`
                : "local speed"}
            </span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Reorder, skip, or tweak any module before class begins. Each module unlocks its quizzes sequentially.
          </p>
        </div>

        <div className="w-48 flex flex-col items-center gap-gutter-xs shrink-0">
          <TeacherSprite state={foxMood} loop size={128} className="w-28 h-28" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
            <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
              <TypewriterText text={foxLine} speedMs={22} />
            </p>
          </div>
        </div>
      </div>

      {/* Plan Overview Bar */}
      <section
        aria-label="Curriculum summary"
        className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
      >
        <div className="flex flex-wrap items-center gap-gutter-lg">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary" aria-hidden="true">
              route
            </span>
            <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {activeModules.length} Modules · {activeScenes} Scenes · {totalEta > 0 ? formatEtaShort(totalEta) : "ETA pending"}
            </span>
          </div>
          <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container">
            Module 1 builds first
          </span>
        </div>

        <button
          type="button"
          disabled={activeModules.length === 0 || starting}
          onClick={() => void beginClass()}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95 disabled:opacity-50"
        >
          <span
            className="material-symbols-outlined text-title-lg"
            style={{ fontVariationSettings: "'FILL' 1" }}
            aria-hidden="true"
          >
            play_arrow
          </span>
          <span className="font-label text-label-lg">{starting ? "Starting…" : "Begin Class"}</span>
        </button>
      </section>

      {/* Module Map List */}
      <section aria-label="Proposed modules" className="flex flex-col gap-gutter-md">
        {modules.map((m, idx) => {
          const isOpen = openDrawer === m.id;
          const scenes = (m.scenes ?? []) as { type?: string; title?: string }[];
          return (
            <article
              key={m.id}
              className={`rounded-lg border p-gutter-md flex flex-col gap-gutter-sm shadow-sm transition-colors ${
                m._skipped
                  ? "bg-light-surface-container-high dark:bg-dark-surface-container-highest border-light-outline-variant dark:border-dark-outline-variant opacity-65"
                  : idx === 0
                    ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-light-tertiary dark:border-dark-tertiary"
                    : "bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-md flex-1 min-w-60">
                  <span className="w-9 h-9 rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container inline-flex items-center justify-center font-mono text-mono-md tabular-nums shrink-0">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{m.title}</h2>
                      {idx === 0 && !m._skipped && (
                        <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container">
                          Starts First
                        </span>
                      )}
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {m.summary}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-gutter-xs">
                  <span className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {m._etaSec > 0 ? formatEtaShort(m._etaSec) : `${scenes.length} scenes`}
                  </span>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                    aria-label="Move module up"
                    className="w-8 h-8 rounded inline-flex items-center justify-center border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95 disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-label-lg">arrow_upward</span>
                  </button>
                  <button
                    type="button"
                    disabled={idx === modules.length - 1}
                    onClick={() => move(idx, 1)}
                    aria-label="Move module down"
                    className="w-8 h-8 rounded inline-flex items-center justify-center border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95 disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-label-lg">arrow_downward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer(isOpen ? null : m.id)}
                    className="px-gutter-sm h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95"
                  >
                    Tweak
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSkip(m.id)}
                    className="px-gutter-sm h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95"
                  >
                    {m._skipped ? "Include" : "Skip"}
                  </button>
                </div>
              </div>

              {/* Scene sequence pills */}
              <div className="flex flex-wrap items-center gap-gutter-xs pl-12">
                {scenes.map((sc, sIdx) => {
                  const isQuiz = sc.type === "quiz";
                  return (
                    <div key={sIdx} className="flex items-center gap-gutter-xs">
                      {sIdx > 0 && (
                        <span
                          className="material-symbols-outlined text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                          aria-hidden="true"
                        >
                          arrow_forward
                        </span>
                      )}
                      <span
                        className={`font-label text-label-sm px-gutter-sm py-0.5 rounded ${
                          isQuiz
                            ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                            : "bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface"
                        }`}
                      >
                        {sIdx + 1}. {SCENE_LABEL[sc.type ?? "slide"] ?? sc.type}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Tweak Drawer */}
              {isOpen && (
                <div className="pl-12 pt-gutter-xs flex flex-wrap gap-gutter-xs panel-enter">
                  {["+ More examples", "Shorter intro", "+ Extra practice"].map((chip) => {
                    const active = m._notes?.includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => addTweak(m.id, chip)}
                        className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm border transition-colors ${
                          active
                            ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-transparent"
                            : "bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant"
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}
