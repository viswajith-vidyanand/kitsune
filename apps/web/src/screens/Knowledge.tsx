/**
 * Knowledge — the graph of what this machine knows about the learner.
 * Derived live from every classroom + every answer, never stored.
 */
import { engine } from "../api/engine";
import { useAsync } from "../hooks";
import { TeacherSprite, TypewriterText, type FoxState } from "../components/TeacherSprite";
import { KnowledgeGraphView } from "../components/KnowledgeGraph";

export function Knowledge({ onOpenLesson }: { onOpenLesson: (lessonId: string) => void }) {
  const { data, loading, error } = useAsync(() => engine.graph().catch(() => null), []);

  if (loading) {
    return (
      <main className="flex-1 flex items-center justify-center">
        <p className="font-mono text-mono-sm">drawing the map…</p>
      </main>
    );
  }
  if (error || !data) {
    return (
      <main className="flex-1 p-gutter-lg">
        <p style={{ color: "var(--color-dark-error)" }}>{error ?? "the engine is offline — start it to see your map."}</p>
      </main>
    );
  }

  const foxMood: FoxState = data.graph.counts.weak > 0 ? "thinking" : "celebrating";
  const foxLine =
    data.graph.counts.weak > 0
      ? `These ${data.graph.counts.weak} spot${data.graph.counts.weak === 1 ? "" : "s"} still need repair — I weave them into what we build next.`
      : "Everything you've answered landed. The map grows with every class.";

  return (
    <main className="flex-1 p-gutter-lg max-w-6xl mx-auto w-full flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Knowledge that carries forward</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Your Knowledge Map</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-2xl">
            Every classroom you build, every module inside it, and every scene you answered — drawn from your own materials.
            Dashed lines are the same idea showing up in more than one room; amber nodes are the spots still under repair.
          </p>
        </div>
        <div className="flex flex-col items-center gap-gutter-xs shrink-0">
          <TeacherSprite state={foxMood} loop size={128} className="w-28 h-28" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center">
            <p className="font-label text-label-sm">
              <TypewriterText text={foxLine} speedMs={22} />
            </p>
          </div>
        </div>
      </div>

      <KnowledgeGraphView graph={data.graph} onPlayScene={onOpenLesson} height={560} />
    </main>
  );
}