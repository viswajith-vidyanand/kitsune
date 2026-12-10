/** Now — live job progress + teacher cues (BUILD.md port #14). */
import { engine } from "../api/engine";
import { useAsync, useJob, useTeacherEvents } from "../hooks";
import { formatTok } from "../lib/format";

export function Now({ jobId, onPlay }: { jobId: string | null; onPlay: (lessonId: string) => void }) {
  const { job, error } = useJob(jobId);
  const teacher = useTeacherEvents();
  const lessons = useAsync(() => engine.lessons(), [job?.done]);

  if (!jobId) {
    return (
      <div className="mx-auto max-w-[980px] p-gutter-lg">
        <h1 className="mb-4 font-display text-[22px] font-semibold">Now</h1>
        <p style={{ color: "var(--color-dark-on-surface-variant)" }}>No active job. Create a classroom to begin.</p>
      </div>
    );
  }

  const ready = job?.modulesReady ?? 0;
  const total = job?.modulesTotal ?? 0;

  return (
    <div className="mx-auto max-w-[980px] p-gutter-lg">
      <h1 className="mb-4 font-display text-[22px] font-semibold">Now</h1>

      <div className="card p-5">
        <div className="flex items-center justify-between">
          <span className="gauge">
            {job?.step} · {ready}/{total} modules
          </span>
          <span className="gauge">{formatTok(job?.tokPerSec ?? null)}</span>
        </div>
        <div className="mt-3 h-2 w-full rounded-full" style={{ background: "var(--color-dark-surface-container-highest)" }}>
          <div
            className="h-2 rounded-full"
            style={{
              width: `${total ? (ready / total) * 100 : 5}%`,
              background: "var(--color-fox)",
              transition: "width 260ms var(--ease-slide)"
            }}
          />
        </div>

        {/* module states — the designed "being prepared" states, not a spinner */}
        <div className="mt-4 flex flex-wrap gap-2">
          {(job as unknown as { modules?: { index: number; title: string; state: string }[] })?.modules?.map((m) => (
            <span
              key={m.index}
              className="chip"
              style={{
                color: m.state === "ready" ? "var(--color-sage)" : m.state === "preparing" ? "var(--color-honey)" : "var(--color-dark-on-surface-variant)"
              }}
            >
              {m.index + 1}. {m.title} — {m.state}
            </span>
          ))}
        </div>

        {job?.warning && (
          <p className="mt-3 text-[12px]" style={{ color: "var(--color-honey)" }}>
            {job.warning}
          </p>
        )}
        {error && <p className="mt-3 text-[12px]" style={{ color: "var(--color-dark-error)" }}>{error}</p>}

        {job?.done && (
          <button
            className="mt-4 w-full rounded-[8px] p-3 font-display"
            style={{ background: "var(--color-fox)", color: "#fff", border: "none", cursor: "pointer" }}
            onClick={() => job.result && onPlay(job.result.classroomId ?? job.result.lessonId)}
          >
            {job.status === "succeeded" ? "Enter the classroom →" : "Open what's ready →"}
          </button>
        )}
      </div>

      {teacher && (
        <div className="card mt-4 flex items-center gap-3 p-4">
          <span className="chip" style={{ background: "var(--color-dark-primary-container)", color: "var(--color-dark-on-primary-container)" }}>
            teacher: {teacher.type}
          </span>
          {teacher.text && <p className="text-[13px]">{teacher.text}</p>}
        </div>
      )}

      <section className="mt-6">
        <h2 className="mb-2 font-display text-[15px]">Finished</h2>
        {lessons.data?.slice(0, 5).map((l) => (
          <button key={l.id} className="card mb-2 flex w-full items-center justify-between p-3" style={{ border: "none", cursor: "pointer" }} onClick={() => onPlay(l.id)}>
            <span className="text-[13px]">{l.title}</span>
            <span className="chip gauge">{l.sceneCount} scenes</span>
          </button>
        ))}
      </section>
    </div>
  );
}