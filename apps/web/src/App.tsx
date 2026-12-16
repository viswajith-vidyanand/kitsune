/**
 * Kitsune shell. Route map matches the owner's 16 mockups:
 *   setup(1-5) → library → intake → plan → prep/now → player(quiz/video) → recap
 *   · tutor · settings
 */
import { useCallback, useEffect, useState } from "react";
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

  const streakDays = scenesCleared > 0 ? Math.max(1, Number(localStorage.getItem("kitsune.streakDays") ?? "1")) : 0;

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
        <div className="content flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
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

          {view === "review" && <Review lessonId={lessonId} onExit={() => go("library")} />}

          {view === "settings" && (
            <Settings
              onReplaySetup={() => {
                localStorage.removeItem("kitsune.setup");
                setSetupStep(1);
                setSetupDone(false);
              }}
            />
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
}
