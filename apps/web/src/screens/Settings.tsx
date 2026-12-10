/** Settings — hardware, model+ETA, providers, about (BUILD.md port #15). */
import { engine } from "../api/engine";
import { useAsync } from "../hooks";
import { formatTok } from "../lib/format";

export function Settings() {
  const sys = useAsync(() => engine.systemInfo().catch(() => null), []);
  const cfg = useAsync(() => engine.config().catch(() => null), []);
  const probe = useAsync(() => engine.cachedProbe().catch(() => ({ cached: null, tokensPerScene: 2500 })), []);

  return (
    <div className="mx-auto max-w-[820px] p-gutter-lg">
      <h1 className="mb-6 font-display text-[22px] font-semibold">Settings</h1>

      <section className="card mb-4 p-4">
        <h2 className="mb-2 font-display text-[15px]">This machine</h2>
        {sys.data ? (
          <div className="flex flex-wrap gap-2">
            <span className="chip gauge">{sys.data.gpu}</span>
            {sys.data.vramGb && <span className="chip gauge">{sys.data.vramGb} GB VRAM</span>}
            <span className="chip gauge">{sys.data.ramGb} GB RAM</span>
            <span className="chip gauge">{sys.data.cores} cores</span>
          </div>
        ) : (
          <p className="text-[12px]">(nvidia-smi not found — CPU-only mode is fine)</p>
        )}
      </section>

      <section className="card mb-4 p-4">
        <h2 className="mb-2 font-display text-[15px]">Model</h2>
        <div className="flex flex-wrap gap-2">
          <span className="chip gauge">{cfg.data?.modelName}</span>
          <span className="chip gauge">ctx {cfg.data?.contextLen}</span>
          <span className="chip gauge">{formatTok(probe.data?.cached?.tokPerSec ?? null)}</span>
        </div>
        <button className="chip mt-3" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={() => void engine.probe().catch(() => {})}>
          Test the engine
        </button>
        <p className="mt-2 text-[11px] gauge" style={{ color: "var(--color-dark-on-surface-variant)" }}>
          Measures this machine's real tok/s — the teacher uses it for honest ETAs.
        </p>
      </section>

      <section className="card mb-4 p-4">
        <h2 className="mb-2 font-display text-[15px]">Providers</h2>
        {cfg.data?.registry.providers.map((p) => (
          <div key={p.id} className="flex items-center justify-between border-b py-2" style={{ borderColor: "var(--color-dark-outline-variant)" }}>
            <div>
              <p className="text-[13px]">{p.name}</p>
              <p className="gauge text-[11px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>{p.baseUrl}</p>
            </div>
            <span className="chip">{p.hasKey ? "key set" : "no key"}</span>
          </div>
        ))}
        <p className="mt-2 text-[11px] gauge" style={{ color: "var(--color-dark-on-surface-variant)" }}>
          Add any OpenAI-compatible provider via POST /api/providers — keys stay on this machine.
        </p>
      </section>

      <section className="card p-4">
        <h2 className="mb-2 font-display text-[15px]">About</h2>
        <p className="text-[12px]">Kitsune — a local-first classroom. Third-party licenses: THIRD_PARTY_LICENSES.md.</p>
      </section>
    </div>
  );
}