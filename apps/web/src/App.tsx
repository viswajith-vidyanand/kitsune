/**
 * Kitsune shell — Step 8 integration build. Functional screens on live data,
 * structured so the owner's ported mockups (design/) replace the internals.
 * Router is hash-based (no extra dep) and matches the rail in BUILD.md.
 */
import { useEffect, useState } from "react";
import { TitleBar, AppRail } from "./components/Shell";
import { Library } from "./screens/Library";
import { NewClassroom } from "./screens/NewClassroom";
import { PlanReview } from "./screens/PlanReview";
import { Now } from "./screens/Now";
import { Player } from "./screens/Player";
import { Settings } from "./screens/Settings";
import { engine } from "./api/engine";
import { inTauri } from "./api/db";

type Route = "library" | "intake" | "plan" | "now" | "player" | "settings";

function route(): Route {
  const h = location.hash.replace("#/", "") as Route;
  return ["library", "intake", "plan", "now", "player", "settings"].includes(h) ? h : "library";
}

export function App() {
  const [view, setView] = useState<Route>(route);
  const [status, setStatus] = useState("llama.cpp · connecting");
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

  const go = (v: Route) => {
    location.hash = `#/${v}`;
    setView(v);
  };

  return (
    <div className={view === "player" ? "app-grid app-grid-immersive" : "app-grid"}>
      <TitleBar status={status} />
      {view !== "player" && <AppRail active={view} onNavigate={go} badge={view === "now" && jobId ? 1 : 0} />}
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
        {view === "plan" && plan && (
          <PlanReview
            plan={plan}
            onGenerate={async () => {
              const g = await engine.generate({ outlineId: outlineId!, outline: plan.outline });
              setJobId(g.jobId);
              go("now");
            }}
          />
        )}
        {view === "now" && <Now jobId={jobId} onPlay={(id) => { setLessonId(id); go("player"); }} />}
        {view === "player" && lessonId && <Player lessonId={lessonId} onExit={() => go("library")} />}
        {view === "settings" && <Settings />}
        {view === "plan" && !plan && <p className="p-8">No plan yet — create a classroom first.</p>}
      </main>
    </div>
  );
}

type PlanRequest = Awaited<ReturnType<typeof engine.plan>>;