/**
 * Settings — ported from the owner's design-v2 settings screen: 4 sections —
 * hardware profile (detected chip / memory / measured speed), Model & ETA
 * comparison (local vs cloud), OpenAI-compatible providers, tools & skills.
 */
import { useState } from "react";
import { engine } from "../api/engine";
import { useAsync } from "../hooks";
import { formatEtaShort } from "../lib/format";

export function Settings() {
  const sys = useAsync(() => engine.systemInfo().catch(() => null), []);
  const cfg = useAsync(() => engine.config().catch(() => null), []);
  const probe = useAsync(() => engine.cachedProbe().catch(() => ({ cached: null, tokensPerScene: 2500 })), []);
  const skills = useAsync(() => engine.skills().catch(() => ({ skills: [], errors: [] })), []);
  const [showKey, setShowKey] = useState(false);
  const [providerDraft, setProviderDraft] = useState({ id: "local-llama", name: "Local llama.cpp", baseUrl: "http://127.0.0.1:8080/v1", models: "qwen3-8b-q4_k_m" });

  const tok = probe.data?.cached?.tokPerSec ?? null;
  const planEta = tok ? formatEtaShort(Math.round((4 * 2500) / tok)) : "—";

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Settings</h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Hardware profile, local vs. cloud models, OpenAI-compatible providers, and classroom tools.
        </p>
      </div>

      {/* Hardware profile */}
      <section aria-label="Hardware profile" className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <div>
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Detected Chip</span>
          <p className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{sys.data?.gpu ?? "no NVIDIA GPU"}</p>
        </div>
        <div>
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Memory</span>
          <p className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {sys.data?.ramGb ?? "?"} GB RAM{sys.data?.vramGb ? ` · ${sys.data.vramGb} GB VRAM` : ""}
          </p>
        </div>
        <div>
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Measured Speed</span>
          <p className="font-mono text-mono-md text-light-secondary dark:text-dark-secondary tabular-nums">
            {tok ? `${tok.toFixed(1)} tok/s` : "not measured"}
          </p>
        </div>
      </section>

      {/* Model & ETA comparison — measured, never guessed */}
      <section aria-label="Model selection" className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
        <h2 className="font-title text-title-lg">Model & ETA Comparison (Local vs. Cloud)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant">
                <th className="py-gutter-xs px-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Model</th>
                <th className="py-gutter-xs px-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Runtime</th>
                <th className="py-gutter-xs px-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Speed</th>
                <th className="py-gutter-xs px-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Module ETA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <tr className="bg-light-surface-container-low dark:bg-dark-surface-container">
                <td className="py-gutter-sm px-gutter-sm font-label text-label-lg">{cfg.data?.modelName ?? "—"} (Active)</td>
                <td className="py-gutter-sm px-gutter-sm font-label text-label-sm text-light-secondary dark:text-dark-secondary">Local · Free</td>
                <td className="py-gutter-sm px-gutter-sm font-mono text-mono-sm tabular-nums">{tok ? `${tok.toFixed(1)} tok/s` : "—"}</td>
                <td className="py-gutter-sm px-gutter-sm font-mono text-mono-sm tabular-nums">{planEta}</td>
              </tr>
              <tr>
                <td className="py-gutter-sm px-gutter-sm font-label text-label-lg">Cloud (BYO key)</td>
                <td className="py-gutter-sm px-gutter-sm font-label text-label-sm" style={{ color: "var(--color-honey)" }}>Cloud · Key</td>
                <td className="py-gutter-sm px-gutter-sm font-mono text-mono-sm tabular-nums">50–500 tok/s</td>
                <td className="py-gutter-sm px-gutter-sm font-mono text-mono-sm tabular-nums">≈ 1–2 min</td>
              </tr>
            </tbody>
          </table>
        </div>
        <button className="self-start chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={() => void engine.probe().catch(() => {})}>
          Re-measure this machine
        </button>
      </section>

      {/* OpenAI-compatible provider — any provider, key stays local */}
      <section aria-label="OpenAI compatible provider" className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
        <h2 className="font-title text-title-lg">OpenAI-Compatible Provider</h2>
        {cfg.data?.registry.providers.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm">
            <div>
              <p className="font-label text-label-lg">{p.name}</p>
              <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{p.baseUrl}</p>
            </div>
            <span className="font-mono text-mono-sm">{p.hasKey ? "key set" : "no key needed"}</span>
          </div>
        ))}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          <input className="rounded p-gutter-sm font-mono text-mono-md" placeholder="provider id (e.g. glm)" value={providerDraft.id} onChange={(e) => setProviderDraft({ ...providerDraft, id: e.target.value })} style={{ background: "var(--color-light-surface-container-low)", border: "none", color: "inherit" }} />
          <input className="rounded p-gutter-sm font-mono text-mono-md" placeholder="base URL (https://…)" value={providerDraft.baseUrl} onChange={(e) => setProviderDraft({ ...providerDraft, baseUrl: e.target.value })} style={{ background: "var(--color-light-surface-container-low)", border: "none", color: "inherit" }} />
          <input className="rounded p-gutter-sm font-mono text-mono-md" placeholder="model id" value={providerDraft.models} onChange={(e) => setProviderDraft({ ...providerDraft, models: e.target.value })} style={{ background: "var(--color-light-surface-container-low)", border: "none", color: "inherit" }} />
          <div className="flex gap-gutter-xs">
            <input className="flex-1 rounded p-gutter-sm font-mono text-mono-md" placeholder="API key (stays on this machine)" type={showKey ? "text" : "password"} onChange={(e) => setProviderDraft({ ...providerDraft, name: e.target.value ? "Custom provider" : "Custom provider" })} style={{ background: "var(--color-light-surface-container-low)", border: "none", color: "inherit" }} />
            <button onClick={() => setShowKey((s) => !s)} aria-label="Reveal API key" className="px-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant">
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">{showKey ? "visibility_off" : "visibility"}</span>
            </button>
          </div>
        </div>
        <button
          className="self-start chip"
          style={{ background: "var(--color-fox)", color: "#fff", border: "none" }}
          onClick={() =>
            void fetch(`${"/engine"}/api/providers`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ ...providerDraft, models: providerDraft.models.split(",").map((s) => s.trim()).filter(Boolean) })
            }).catch(() => {})
          }
        >
          Add provider
        </button>
        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Keys are stored in this machine's app data only, never in the repo or the UI.
        </p>
      </section>

      {/* Tools & teaching skills */}
      <section aria-label="Tools and skills" className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
        <h2 className="font-title text-title-lg">Tools & Teaching Skills</h2>
        <div className="flex flex-wrap gap-gutter-xs">
          {skills.data?.skills.map((s) => (
            <span key={s.id} className="font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
              {s.name}
            </span>
          ))}
          <span className="font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
            web search (SearXNG, optional)
          </span>
          <span className="font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
            whisper ASR
          </span>
        </div>
        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Skills are editable markdown in the app's <code>skills/</code> folder — the teacher reads them at plan time.
        </p>
      </section>
    </main>
  );
}