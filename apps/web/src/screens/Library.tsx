/** Library — live lessons from the engine (BUILD.md port #6). */
import { engine } from "../api/engine";
import { useAsync } from "../hooks";
import { formatEtaShort } from "../lib/format";

export function Library({ onPlay }: { onPlay: (lessonId: string) => void }) {
  const { data: lessons, loading, error } = useAsync(() => engine.lessons(), []);
  return (
    <div className="mx-auto max-w-[1100px] p-gutter-lg">
      <h1 className="mb-1 font-display text-[22px] font-semibold">Library</h1>
      <p className="mb-6 text-[13px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>
        Your classrooms. Each one was built from your materials by the teacher on this machine.
      </p>
      {loading && <p className="gauge">loading…</p>}
      {error && <p style={{ color: "var(--color-dark-error)" }}>{error}</p>}
      {!loading && lessons?.length === 0 && (
        <div className="card p-8 text-center">
          <p className="mb-2 font-display text-[16px]">No classrooms yet</p>
          <p style={{ color: "var(--color-dark-on-surface-variant)" }}>
            Drop a PDF, a YouTube link, or just tell the teacher what you want to learn.
          </p>
        </div>
      )}
      <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
        {lessons?.map((l) => (
          <button
            key={l.id}
            className="card p-4 text-left"
            style={{ cursor: "pointer", border: "none" }}
            onClick={() => onPlay(l.id)}
          >
            <p className="font-display text-[16px] font-semibold">{l.title}</p>
            <p className="mt-1 line-clamp-2 text-[12px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>
              {l.description}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <span className="chip gauge">{l.sceneCount} scenes</span>
              {l.completedScenes > 0 && (
                <span className="chip" style={{ color: "var(--color-sage)" }}>
                  {l.completedScenes}/{l.sceneCount} done
                </span>
              )}
            </div>
            <span className="mt-3 block text-[11px] gauge" style={{ color: "var(--color-dark-on-surface-variant)" }}>
              {l.createdAt.slice(0, 10)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export { formatEtaShort };