/**
 * Settings — ported 1:1 from the owner's settings mockup:
 * Hardware Profile 3-col panel, Model & ETA Comparison table + re-measure,
 * OpenAI-Compatible Provider form (with reveal key + live save), Tools & Skills,
 * and Replay Setup Tour affordance.
 */
import { useState } from "react";
import { engine } from "../api/engine";
import { useAsync } from "../hooks";
import { formatEtaShort } from "../lib/format";
import { ModelSetupPanel } from "../components/ModelSetupPanel";

export function Settings({ onReplaySetup }: { onReplaySetup?: () => void }) {
  const sys = useAsync(() => engine.systemInfo().catch(() => null), []);
  const cfg = useAsync(() => engine.config().catch(() => null), []);
  const probe = useAsync(() => engine.cachedProbe().catch(() => ({ cached: null, tokensPerScene: 2500 })), []);
  const skills = useAsync(() => engine.skills().catch(() => ({ skills: [], errors: [] })), []);
  const [showKey, setShowKey] = useState(false);
  const [probing, setProbing] = useState(false);
  const [probeErr, setProbeErr] = useState<string | null>(null);
  const [measuredTok, setMeasuredTok] = useState<number | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [providerDraft, setProviderDraft] = useState({
    id: "local-llama",
    name: "Local llama.cpp",
    baseUrl: "http://127.0.0.1:8080/v1",
    models: "qwen3-8b-q4_k_m",
    apiKey: ""
  });

  const tok = measuredTok ?? probe.data?.cached?.tokPerSec ?? null;
  const planEta = tok ? formatEtaShort(Math.round((4 * (probe.data?.tokensPerScene ?? 2500)) / tok)) : "—";

  const remeasure = async () => {
    setProbing(true);
    setProbeErr(null);
    try {
      const r = await engine.probe();
      if (r.tokPerSec != null) setMeasuredTok(r.tokPerSec);
    } catch (e) {
      setProbeErr(e instanceof Error ? e.message : "Could not reach active model server.");
    } finally {
      setProbing(false);
    }
  };

  const saveProvider = async () => {
    setSaveMsg(null);
    try {
      const r = await engine.saveProvider({
        id: providerDraft.id.trim() || "custom",
        name: providerDraft.name.trim() || providerDraft.id.trim() || "Custom provider",
        baseUrl: providerDraft.baseUrl.trim(),
        apiKey: providerDraft.apiKey.trim() || undefined,
        models: providerDraft.models
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        activate: true
      });
      setSaveMsg(r.ok ? `Saved & activated ${r.activeModel ?? "provider"}.` : "Save failed");
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg pb-16">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Settings</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Hardware profile, local vs. cloud models, OpenAI-compatible providers, and classroom tools.
          </p>
        </div>
        {onReplaySetup && (
          <button
            type="button"
            onClick={onReplaySetup}
            className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg"
          >
            Replay Setup Tour
          </button>
        )}
      </div>

      {/* Hardware Scan + Model Scanner / Downloader / API Key Setup */}
      <ModelSetupPanel />

      {/* Hardware Profile Summary */}
      <section
        aria-label="Hardware profile"
        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md grid grid-cols-1 sm:grid-cols-3 gap-gutter-md"
      >
        {/* min-h reserves the resolved line so the panel does not grow 145px and
                     reflow everything below it when system info finally lands. */}
          <div>
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Detected Chip
          </span>
          <p className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface min-h-6 line-clamp-2">
            {sys.loading
              ? "Detecting…"
              : sys.data?.gpu && sys.data.gpu !== "unknown"
                ? sys.data.gpu
                : sys.data?.cpu ?? "Local CPU"}
          </p>
        </div>
        <div>
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Memory
          </span>
          <p className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums min-h-[18px]">
            {sys.loading
              ? "Detecting…"
              : sys.data
                ? `${sys.data.ramGb} GB RAM${sys.data.vramGb ? ` · ${sys.data.vramGb} GB VRAM` : ""}`
                : "Unavailable"}
          </p>
        </div>
        <div>
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Measured Speed
          </span>
          <p className="font-mono text-mono-md text-light-secondary dark:text-dark-secondary tabular-nums">
            {tok != null ? `${tok.toFixed(1)} tok/s` : "not measured"}
          </p>
        </div>
      </section>

      {/* Model & ETA Comparison Table */}
      <section
        aria-label="Model selection"
        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Model &amp; ETA Comparison (Local vs. Cloud)
          </h2>
          <button
            type="button"
            disabled={probing}
            onClick={() => void remeasure()}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg active:scale-95 disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              refresh
            </span>
            <span>{probing ? "Measuring…" : "Re-measure Speed"}</span>
          </button>
        </div>
        {probeErr && (
          <p className="font-mono text-mono-sm text-light-error dark:text-dark-error">{probeErr}</p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant">
                <th className="py-gutter-xs px-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Model
                </th>
                <th className="py-gutter-xs px-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Runtime
                </th>
                <th className="py-gutter-xs px-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Speed
                </th>
                <th className="py-gutter-xs px-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Module ETA
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <tr className="bg-light-surface-container-low dark:bg-dark-surface-container">
                <td className="py-gutter-sm px-gutter-sm font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  {cfg.data?.modelName ?? "qwen3-8b-q4_k_m"} (Active)
                </td>
                <td className="py-gutter-sm px-gutter-sm font-label text-label-sm text-light-secondary dark:text-dark-secondary">
                  Local · Free
                </td>
                <td className="py-gutter-sm px-gutter-sm font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {tok != null ? `${tok.toFixed(1)} tok/s` : "—"}
                </td>
                <td className="py-gutter-sm px-gutter-sm font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {planEta}
                </td>
              </tr>
              <tr>
                <td className="py-gutter-sm px-gutter-sm font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  OpenAI-Compatible Cloud (BYO Key)
                </td>
                <td className="py-gutter-sm px-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Cloud API
                </td>
                <td className="py-gutter-sm px-gutter-sm font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  50–200 tok/s
                </td>
                <td className="py-gutter-sm px-gutter-sm font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  ~1–2 min
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* OpenAI-Compatible Provider + Tools Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
        <section
          aria-label="OpenAI compatible provider"
          className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
        >
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            OpenAI-Compatible Provider
          </h2>
          {cfg.data?.registry.providers.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <div>
                <p className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{p.name}</p>
                <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{p.baseUrl}</p>
              </div>
              <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary">
                {p.hasKey ? "key set" : "no key"}
              </span>
            </div>
          ))}

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="baseUrlInput" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Base URL
            </label>
            <input
              id="baseUrlInput"
              type="url"
              value={providerDraft.baseUrl}
              onChange={(e) => setProviderDraft({ ...providerDraft, baseUrl: e.target.value })}
              className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
            <input
              type="text"
              placeholder="provider id (e.g. openai)"
              value={providerDraft.id}
              onChange={(e) => setProviderDraft({ ...providerDraft, id: e.target.value })}
              className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
            />
            <input
              type="text"
              placeholder="model id"
              value={providerDraft.models}
              onChange={(e) => setProviderDraft({ ...providerDraft, models: e.target.value })}
              className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="apiKeyInput" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              API Key (stored locally only)
            </label>
            <div className="flex gap-gutter-xs">
              <input
                id="apiKeyInput"
                type={showKey ? "text" : "password"}
                value={providerDraft.apiKey}
                onChange={(e) => setProviderDraft({ ...providerDraft, apiKey: e.target.value })}
                placeholder="sk-…"
                className="flex-1 px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label="Reveal API key"
                className="px-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                  {showKey ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm pt-gutter-xs">
            <button
              type="button"
              onClick={() => void saveProvider()}
              className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg active:scale-95"
            >
              Save Provider
            </button>
            {saveMsg && (
              <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary">{saveMsg}</span>
            )}
          </div>
        </section>

        <section
          aria-label="Tools and skills"
          className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
        >
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Tools &amp; Teaching Skills
          </h2>
          <div className="flex flex-wrap gap-gutter-xs">
            {(skills.data?.skills ?? []).map((s) => (
              <span
                key={s.id}
                className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
              >
                {s.name}
              </span>
            ))}
            <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
              llama-server · Local
            </span>
            <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
              yt-dlp + Whisper · Ready
            </span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant pt-gutter-xs">
            Skills are editable Markdown files in the app’s <code>skills/</code> folder — the planner reads them when building modules.
          </p>
          <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Kitsune v0.1.0 · MIT License · Local-first Study Harness
          </p>
        </section>
      </div>
    </main>
  );
}
