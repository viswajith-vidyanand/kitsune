/** PlanReview — the module map with per-module pricing (BUILD.md port #8). */
import { engine } from "../api/engine";
import { useAsync } from "../hooks";
import { formatEtaShort } from "../lib/format";

export function PlanReview({
  plan,
  onGenerate
}: {
  plan: Awaited<ReturnType<typeof engine.plan>>;
  onGenerate: () => void | Promise<void>;
}) {
  const probe = useAsync(() => engine.cachedProbe().catch(() => ({ cached: null, tokensPerScene: 2500 })), []);
  const total = plan.eta?.totalSeconds ?? 0;

  return (
    <div className="mx-auto max-w-[980px] p-gutter-lg">
      <h1 className="mb-1 font-display text-[22px] font-semibold">The plan</h1>
      <p className="mb-6 text-[13px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>
        {plan.outline.description}
      </p>

      <div className="mb-6 flex items-center gap-3">
        <span className="chip gauge">
          {probe.data?.cached ? `${probe.data.cached.tokPerSec.toFixed(1)} tok/s on this machine` : "measuring…"}
        </span>
        {total > 0 && <span className="chip gauge">full course ≈ {formatEtaShort(total)}</span>}
        {plan.source === "repair-fallback" && (
          <span className="chip" style={{ color: "var(--color-honey)" }}>
            needed a second try to get valid JSON
          </span>
        )}
      </div>

      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
        {plan.manifest.map((m) => (
          <div key={m.id} className="card p-4">
            <p className="font-display text-[15px] font-semibold">
              {m.index + 1}. {m.title}
            </p>
            <p className="mt-1 text-[12px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>
              {m.summary}
            </p>
            <div className="mt-3 flex gap-2">
              <span className="chip gauge">{m.scenes} scenes</span>
              <span className="chip gauge">≈ {formatEtaShort(m.etaSeconds)}</span>
            </div>
          </div>
        ))}
      </div>

      <button
        className="mt-6 w-full rounded-[8px] p-3 font-display text-[15px]"
        style={{ background: "var(--color-fox)", color: "#fff", border: "none", cursor: "pointer" }}
        onClick={onGenerate}
      >
        Start Class →
      </button>
      <p className="mt-2 text-center text-[11px] gauge" style={{ color: "var(--color-dark-on-surface-variant)" }}>
        Module 1 builds first — class begins while the rest finish in the background.
      </p>
    </div>
  );
}