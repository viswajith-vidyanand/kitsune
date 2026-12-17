/**
 * Kitsune shell. Route map matches the owner's 16 mockups:
 *   setup(1-5) → library → intake → plan → prep/now → player(quiz/video) → recap
 *   · tutor · settings
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { TitleBar, AppRail } from "./components/Shell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ResizeHandles } from "./components/ResizeHandles";
import { Setup } from "./screens/Setup";
import { Library } from "./screens/Library";
import { NewClassroom } from "./screens/NewClassroom";
import { PlanReview } from "./screens/PlanReview";
import { ModulePreparing } from "./screens/ModulePreparing";
import { Now } from "./screens/Now";
import { Player } from "./screens/Player";
import { SessionRecap } from "./screens/SessionRecap";
import { TutorChat } from "./screens/TutorChat";
import { Review } from "./screens/Review";
import { Knowledge } from "./screens/Knowledge";
import { Settings } from "./screens/Settings";
import { engine, type PlanResponse } from "./api/engine";
import { inTauri } from "./api/db";

type Route =
  | "library"
  | "intake"
  | "plan"
  | "preparing"
  | "now"
  | "player"
  | "recap"
  | "review"
  | "knowledge"
  | "tutor"
  | "settings";

const ROUTES: Route[] = ["library", "intake", "plan", "preparing", "now", "player", "recap", "review", "knowledge", "tutor", "settings"];

/** Days on which the learner cleared at least one scene (ISO yyyy-mm-dd).
 *  The study streak is derived by counting back through this set. */
const STUDY_DAYS_KEY = "kitsune.studyDays";

/** Stamp today as a study day (idempotent), so the streak can be derived. */
function stampStudyDay() {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const days = new Set(
      (JSON.parse(localStorage.getItem(STUDY_DAYS_KEY) ?? "[]") as unknown[]).filter(
        (d): d is string => typeof d === "string"
      )
    );
    days.add(today);
    localStorage.setItem(STUDY_DAYS_KEY, JSON.stringify([...days]));
  } catch {
    /* a full or unreadable storage must never break clearing a scene */
  }
}

function route(): Route {
  const h = location.hash.replace("#/", "") as Route;
  return ROUTES.includes(h) ? h : "library";
}

export function App() {
  const [view, setView] = useState<Route>(route);
  const [status, setStatus] = useState("llama.cpp · connecting");
  const [setupDone, setSetupDone] = useState(() => localStorage.getItem("kitsune.setup") === "done");
  const [setupStep, setSetupStep] = useState(1);
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("kitsune.theme");
    if (saved === "light") {
      document.documentElement.classList.remove("dark");
      return false;
    }
    if (saved === "dark") {
      document.documentElement.classList.add("dark");
      return true;
    }
    return document.documentElement.classList.contains("dark");
  });
  const [lessonId, setLessonId] = useState<string | null>(() => localStorage.getItem("kitsune.lastLessonId"));
  const [jobId, setJobId] = useState<string | null>(null);
  const [outlineId, setOutlineId] = useState<string | null>(null);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [scenesCleared, setScenesCleared] = useState(0);
  /** cues due for spaced review — the rail's Review badge */
  const [dueBadge, setDueBadge] = useState(0);
  /** how many scenes were cleared when we last stamped a study day */
  const lastStampedRef = useRef<number>(-1);

  const selectLesson = useCallback((id: string) => {
    localStorage.setItem("kitsune.lastLessonId", id);
    setLessonId(id);
  }, []);

  useEffect(() => {
    const onHash = () => setView(route());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    const ping = async () => {
      try {
        const [c, p, lessons] = await Promise.all([
          engine.config(),
          engine.cachedProbe().catch(() => null),
          engine.lessons().catch(() => [])
        ]);
        const tok = p?.cached?.tokPerSec;
        setStatus(
          tok != null
            ? `${c.modelName} · ${tok.toFixed(1)} tok/s`
            : `${c.modelName} · ctx ${c.contextLen} · ${inTauri() ? "native" : "local"}`
        );
        const cleared = lessons.reduce((n, l) => n + (l.completedScenes ?? 0), 0);
        // the streak is derived from study days, so a newly cleared scene must
        // stamp TODAY — otherwise the streak silently stops advancing
        if (cleared > (lastStampedRef.current ?? -1)) stampStudyDay();
        lastStampedRef.current = cleared;
        setScenesCleared(cleared);
        // cues due for spaced review — the rail badge
        engine
          .dueCards()
          .then((r) => setDueBadge(Array.isArray(r?.cards) ? r.cards.length : 0))
          .catch(() => {});
        if (lessons.length > 0) {
          setLessonId((cur) => {
            if (cur && lessons.some((l) => l.id === cur)) return cur;
            const fallback = lessons[0]!.id;
            localStorage.setItem("kitsune.lastLessonId", fallback);
            return fallback;
          });
        }
      } catch {
        setStatus("engine · offline");
      }
    };
    void ping();
    const t = setInterval(ping, 15_000);
    return () => clearInterval(t);
  }, [view]);

  const go = (v: string) => {
    const r = (ROUTES.includes(v as Route) ? v : "library") as Route;
    location.hash = `#/${r}`;
    setView(r);
  };

  const applyTheme = (nextDark: boolean) => {
    document.documentElement.classList.add("kx-theme");
    setDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    localStorage.setItem("kitsune.theme", nextDark ? "dark" : "light");
    window.setTimeout(() => document.documentElement.classList.remove("kx-theme"), 480);
  };

  const toggleTheme = () => applyTheme(!dark);

  const handleWindow = async (action: "minimize" | "maximize" | "close") => {
    if (!inTauri()) return;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      if (action === "minimize") await win.minimize();
      else if (action === "maximize") await win.toggleMaximize();
      else if (action === "close") await win.close();
    } catch {
      /* browser preview fallback */
    }
  };

  // The study streak is DERIVED, never a stored counter: nothing in the app ever
  // wrote `kitsune.streakDays`, so it showed a hardcoded "1 Day" forever (and a
  // garbage value rendered as "NaN Day"). Every cleared scene stamps its own day
  // in localStorage; the streak is the run of consecutive days ending today.
  const streakDays = (() => {
    if (scenesCleared <= 0) return 0;
    const days = new Set<string>();
    try {
      for (const d of JSON.parse(localStorage.getItem(STUDY_DAYS_KEY) ?? "[]") as unknown[]) {
        if (typeof d === "string") days.add(d);
      }
    } catch {
      /* a corrupt key must not break the shell */
    }
    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    // today's stamp is written at clear time, so the day is already present
    let n = 0;
    const cursor = new Date(today);
    while (days.has(iso(cursor))) {
      n += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return n;
  })();

  /* first run: the owner's 5-step setup arc */
  if (!setupDone) {
    return (
      <ErrorBoundary>
        <ResizeHandles />
        <div className="app-grid app-grid-setup">
          <TitleBar
            status={status}
            progress={`Setup · Step ${setupStep} of 5`}
            onToggleTheme={toggleTheme}
            isDark={dark}
            onWindow={handleWindow}
          />
          <div className="content flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
            <Setup
              step={setupStep}
              onStepChange={setSetupStep}
              isDark={dark}
              onSelectRoom={(r) => applyTheme(r === "dark")}
              onDone={() => {
                localStorage.setItem("kitsune.setup", "done");
                setSetupDone(true);
                go("library");
              }}
            />
          </div>
        </div>
      </ErrorBoundary>
    );
  }

  const headerBadge =
    view === "plan"
      ? "Plan Review"
      : view === "preparing"
        ? "Workbench"
        : view === "recap"
          ? "Session Recap"
          : undefined;

  const immersive = view === "player" || view === "preparing" || view === "recap";

  return (
    <ErrorBoundary>
      <ResizeHandles />
      <div className={immersive ? "app-grid app-grid-immersive" : "app-grid"}>
        <TitleBar
          status={status}
          progress={headerBadge}
          onToggleTheme={toggleTheme}
          isDark={dark}
          onWindow={handleWindow}
        />
        {!immersive && (
          <AppRail
            active={view}
            onNavigate={go}
            badge={jobId ? 1 : 0}
            dueBadge={dueBadge}
            streakDays={streakDays}
            scenesCleared={scenesCleared}
          />
        )}
        {/* Each screen gets its OWN boundary. A single boundary wrapped the
            whole grid, so a crash in any screen took the titlebar and rail with
            it — and with hash routing a reload landed back on the same crashing
            screen. Now the shell stays alive and the rail is still there to
            navigate out. */}
        <div className="content flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
          <ErrorBoundary>
          {view === "library" && (
            <Library
              onPlay={(id) => {
                selectLesson(id);
                go("player");
              }}
              onNew={() => go("intake")}
              activeJobId={jobId}
              onOpenNow={() => go("now")}
              onResumeBuild={async (outlineId) => {
                try {
                  const stored = await engine.outline(outlineId);
                  setOutlineId(stored.outlineId);
                  const g = await engine.generate({ outlineId: stored.outlineId, outline: stored.outline });
                  setJobId(g.jobId);
                  go("now");
                } catch (e) {
                  console.error("resume failed", e);
                }
              }}
            />
          )}

          {view === "intake" && (
            <NewClassroom
              onPlanned={(p) => {
                setPlan(p);
                setOutlineId(p.outlineId);
                go("plan");
              }}
            />
          )}

          {view === "plan" &&
            (plan ? (
              <PlanReview
                plan={plan}
                onBack={() => go("intake")}
                onGenerate={async (updatedOutline) => {
                  const g = await engine.generate({ outlineId: outlineId!, outline: updatedOutline });
                  setJobId(g.jobId);
                  go("preparing");
                }}
              />
            ) : (
              <div className="p-gutter-xl max-w-3xl mx-auto flex flex-col gap-gutter-md">
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No plan yet — create a classroom first.
                </p>
                <button
                  type="button"
                  onClick={() => go("intake")}
                  className="self-start px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg"
                >
                  New Classroom
                </button>
              </div>
            ))}

          {view === "now" && (
            <Now
              jobId={jobId}
              onPlay={(id) => {
                selectLesson(id);
                go("player");
              }}
              onOpenPreparing={() => go("preparing")}
            />
          )}

          {view === "preparing" && (
            <ModulePreparing
              jobId={jobId}
              moduleIndex={0}
              moduleTitle={plan?.outline.modules[0]?.title ?? "Module 1"}
              onBack={() => go("library")}
              onReady={(id) => {
                selectLesson(id);
                go("player");
              }}
            />
          )}

          {view === "player" && lessonId && <Player lessonId={lessonId} onExit={() => go("recap")} />}

          {view === "player" && !lessonId && (
            <main className="flex-1 p-gutter-xl max-w-2xl mx-auto w-full flex flex-col justify-center gap-gutter-md">
              <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-xl text-center">
                <h1 className="font-display text-display-md text-light-on-surface dark:text-dark-on-surface">
                  No active lesson selected
                </h1>
                <p className="mt-2 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Pick a classroom from your Library to launch the player.
                </p>
                <button
                  type="button"
                  onClick={() => go("library")}
                  className="mt-4 h-10 px-5 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                >
                  Back to Library
                </button>
              </div>
            </main>
          )}

          {view === "recap" && lessonId && (
            <SessionRecap
              lessonId={lessonId}
              streakDays={streakDays}
              onContinue={() => go("library")}
              onReview={() => go("review")}
            />
          )}

          {view === "review" && <Review lessonId={lessonId} onExit={() => go("library")} />}

          {view === "knowledge" && (
            <Knowledge
              onOpenLesson={(id) => {
                setLessonId(id);
                go("player");
              }}
            />
          )}

          {view === "recap" && !lessonId && (
            <main className="flex-1 p-gutter-xl max-w-2xl mx-auto w-full flex flex-col justify-center gap-gutter-md">
              <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-xl text-center">
                <h1 className="font-display text-display-md text-light-on-surface dark:text-dark-on-surface">
                  No recent session found
                </h1>
                <button
                  type="button"
                  onClick={() => go("library")}
                  className="mt-4 h-10 px-5 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
                >
                  Back to Library
                </button>
              </div>
            </main>
          )}

          {view === "tutor" && <TutorChat lessonId={lessonId} />}

          {view === "settings" && (
            <Settings
              onReplaySetup={() => {
                localStorage.removeItem("kitsune.setup");
                setSetupStep(1);
                setSetupDone(false);
              }}
            />
          )}
          </ErrorBoundary>
        </div>
      </div>
    </ErrorBoundary>
  );
}
