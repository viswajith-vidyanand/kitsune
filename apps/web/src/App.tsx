/**
 * Kitsune shell. Route map matches the owner's 16 mockups:
 *   setup(1-5) → library → intake → plan → now → player(quiz/video) → recap
 *   · tutor · settings
 */
import { useEffect, useState } from "react";
import { TitleBar, AppRail } from "./components/Shell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Setup } from "./screens/Setup";
import { Library } from "./screens/Library";
import { NewClassroom } from "./screens/NewClassroom";
import { PlanReview } from "./screens/PlanReview";
import { ModulePreparing } from "./screens/ModulePreparing";
import { Now } from "./screens/Now";
import { Player } from "./screens/Player";
import { SessionRecap } from "./screens/SessionRecap";
import { TutorChat } from "./screens/TutorChat";
import { Settings } from "./screens/Settings";
import { engine } from "./api/engine";
import { inTauri } from "./api/db";

type Route =
  | "library"
  | "intake"
  | "plan"
  | "preparing"
  | "now"
  | "player"
  | "recap"
  | "tutor"
  | "settings";

const ROUTES: Route[] = ["library", "intake", "plan", "preparing", "now", "player", "recap", "tutor", "settings"];

function route(): Route {
  const h = location.hash.replace("#/", "") as Route;
  return ROUTES.includes(h) ? h : "library";
}

export function App() {
  const [view, setView] = useState<Route>(route);
  const [status, setStatus] = useState("llama.cpp · connecting");
  const [setupDone, setSetupDone] = useState(() => localStorage.getItem("kitsune.setup") === "done");
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [outlineId, setOutlineId] = useState<string | null>(null);
  const [plan, setPlan] = useState<PlanRequest | null>(null);

  useEffect(() => {
    const onHash = () => setView(route());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    const ping = () =>
      engine
        .config()
        .then((c) => setStatus(`${c.modelName} · ctx ${c.contextLen} · ${inTauri() ? "native" : "browser"}`))
        .catch(() => setStatus("engine · offline"));
    void ping();
    const t = setInterval(ping, 15_000);
    return () => clearInterval(t);
  }, []);

  const go = (v: string) => {
    const r = (ROUTES.includes(v as Route) ? v : "library") as Route;
    location.hash = `#/${r}`;
    setView(r);
  };

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
  };

  /* first run: the owner's 5-step setup arc */
  if (!setupDone) {
    return (
      <ErrorBoundary>
        <div className="app-grid app-grid-setup">
          <TitleBar status={status} progress="Setup" onToggleTheme={toggleTheme} isDark={dark} />
          <Setup
            onDone={() => {
              localStorage.setItem("kitsune.setup", "done");
              setSetupDone(true);
            }}
          />
        </div>
      </ErrorBoundary>
    );
  }

  const immersive = view === "player" || view === "preparing" || view === "recap";

  return (
    <ErrorBoundary>
      <div className={immersive ? "app-grid app-grid-immersive" : "app-grid"}>
        <TitleBar status={status} onToggleTheme={toggleTheme} isDark={dark} />
        {!immersive && (
          <AppRail
            active={view}
            onNavigate={go}
            badge={view === "now" && jobId ? 1 : 0}
          />
        )}
        <main className="content">
        {view === "library" && (
          <Library
            onPlay={(id) => {
              setLessonId(id);
              go("player");
            }}
            onNew={() => go("intake")}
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
              onGenerate={async () => {
                const g = await engine.generate({ outlineId: outlineId!, outline: plan.outline });
                setJobId(g.jobId);
                go("now");
              }}
            />
          ) : (
            <p className="p-8">No plan yet — create a classroom first.</p>
          ))}

        {view === "now" && (
          <Now
            jobId={jobId}
            onPlay={(id) => {
              setLessonId(id);
              go("player");
            }}
            onOpenPreparing={() => go("preparing")}
          />
        )}

        {view === "preparing" && (
          <ModulePreparing
            jobId={jobId}
            moduleIndex={0}
            moduleTitle={plan?.outline.modules[1]?.title ?? "Building"}
            onBack={() => go("library")}
          />
        )}

        {view === "player" && lessonId && <Player lessonId={lessonId} onExit={() => go("recap")} />}

        {view === "recap" && lessonId && (
          <SessionRecap
            lessonId={lessonId}
            onContinue={() => {
              go("library");
            }}
          />
        )}

        {view === "tutor" && <TutorChat lessonId={lessonId} />}

        {view === "settings" && <Settings />}
        </main>
      </div>
    </ErrorBoundary>
  );
}

type PlanRequest = Awaited<ReturnType<typeof engine.plan>>;