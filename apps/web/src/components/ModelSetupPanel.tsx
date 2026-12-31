/**
 * Shared Hardware & AI Source Manager used by both Setup Step 3 and Settings:
 *   1. Real Hardware Detection (GPU/VRAM, RAM, CPU, Disk) + Re-detect button
 *   2. Installed Model Scanner (Kitsune GGUFs, Ollama, LM Studio, Downloads)
 *   3. Compatible Model Recommendations + One-Click HuggingFace GGUF Download
 *   4. Bring Your Own AI via API Key (OpenAI, OpenRouter, Groq, DeepSeek, Gemini, Custom)
 */
import { useCallback, useEffect, useState } from "react";
import { engine, type Config } from "../api/engine";
import type { DiscoveredModel, ModelCompatibility, ModelDownloadState, RecommendedModel, SystemInfo } from "@kitsune/core";
import type { FoxState } from "./TeacherSprite";

const COMPAT_STYLE: Record<ModelCompatibility, { label: string; cls: string }> = {
  optimal: {
    label: "Optimal Fit",
    cls: "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
  },
  hybrid: {
    label: "Hybrid GPU+RAM",
    cls: "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
  },
  tight: {
    label: "CPU / Slow",
    cls: "bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
  },
  "too-heavy": {
    label: "Too Heavy",
    cls: "bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
  }
};

const API_PRESETS = [
  { id: "openai", name: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { id: "openrouter", name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "qwen/qwen3-14b" },
  { id: "groq", name: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile" },
  { id: "deepseek", name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  { id: "gemini", name: "Gemini (OpenAI-compat)", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash" },
  { id: "custom-api", name: "Custom OpenAI-Compatible", baseUrl: "http://127.0.0.1:1234/v1", model: "local-model" }
] as const;

export function ModelSetupPanel({
  contextLen = 16384,
  onExplain,
  onUpdated
}: {
  contextLen?: number;
  onExplain?: (line: string, mood?: FoxState) => void;
  onUpdated?: () => void;
}) {
  const [tab, setTab] = useState<"installed" | "download" | "apikey">("installed");
  const [sys, setSys] = useState<SystemInfo | null>(null);
  const [sysLoading, setSysLoading] = useState(true);
  const [sysErr, setSysErr] = useState<string | null>(null);
  const [cfg, setCfg] = useState<Config | null>(null);

  const [installed, setInstalled] = useState<DiscoveredModel[]>([]);
  const [catalog, setCatalog] = useState<RecommendedModel[]>([]);
  const [scanning, setScanning] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusErr, setStatusErr] = useState<string | null>(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);

  const [dl, setDl] = useState<ModelDownloadState | null>(null);

  const [presetId, setPresetId] = useState<string>("openai");
  const [providerName, setProviderName] = useState("OpenAI");
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [apiModel, setApiModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [savingApi, setSavingApi] = useState(false);

  const loadAll = useCallback(async () => {
    setSysLoading(true);
    setSysErr(null);
    setScanning(true);
    try {
      const [disc, cat, curCfg] = await Promise.all([
        engine.discoverModels(),
        engine.modelCatalog(),
        engine.config().catch(() => null)
      ]);
      setSys(disc.system);
      setInstalled(disc.models);
      setCatalog(cat.catalog);
      setDl(cat.download);
      if (curCfg) setCfg(curCfg);
      // If nothing is installed locally yet, nudge user straight to Recommended Download
      if (disc.models.length === 0) setTab((cur) => (cur === "installed" ? "download" : cur));
    } catch (e) {
      setSysErr(e instanceof Error ? e.message : "Engine offline — cannot inspect hardware.");
    } finally {
      setSysLoading(false);
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Poll live download progress while downloading
  useEffect(() => {
    if (!dl || dl.state !== "downloading") return;
    const t = window.setInterval(async () => {
      try {
        const next = await engine.downloadStatus();
        setDl(next);
        if (next.state === "ready") {
          onExplain?.(`Installed ${next.filename} and started local llama-server! Ready to test speed next.`, "celebrating");
          setStatusMsg(`Installed & activated ${next.filename}.`);
          setStatusErr(null);
          await loadAll();
          onUpdated?.();
        } else if (next.state === "failed") {
          setStatusErr(next.error ?? "Download failed");
          onExplain?.("That download hit an error — check your network or try another model.", "sad");
        }
      } catch {
        /* retry next tick */
      }
    }, 900);
    return () => window.clearInterval(t);
  }, [dl, loadAll, onExplain, onUpdated]);

  const chooseInstalled = async (m: DiscoveredModel) => {
    setSelectingId(m.id);
    setStatusErr(null);
    setStatusMsg(null);
    onExplain?.(`Switching local brain to ${m.name}…`, "thinking");
    try {
      const r = await engine.selectModel({
        source: m.source === "running-server" ? "local-file" : m.source,
        modelName: m.name,
        path: m.path,
        contextLen
      });
      setStatusMsg(r.runtime?.message ?? `Active model set to ${r.activeModel}.`);
      onExplain?.(`${m.name} is now active! You can benchmark its real tok/s in the next step.`, "celebrating");
      await loadAll();
      onUpdated?.();
    } catch (e) {
      setStatusErr(e instanceof Error ? e.message : String(e));
      onExplain?.("Couldn't switch to that model—check the error message below.", "sad");
    } finally {
      setSelectingId(null);
    }
  };

  const pullModel = async (m: RecommendedModel) => {
    setStatusErr(null);
    setStatusMsg(null);
    if (m.installed && m.installedPath) {
      await chooseInstalled({
        id: m.id,
        name: m.filename.replace(/\.gguf$/i, ""),
        source: "kitsune",
        path: m.installedPath,
        sizeGb: m.sizeGb,
        compatibility: m.compatibility,
        fitLabel: m.fitLabel,
        active: false
      });
      return;
    }
    try {
      const started = await engine.startModelDownload(m.id, contextLen);
      setDl(started);
      onExplain?.(`Pulling ${m.name} (${m.sizeGb} GB) directly to your local folder…`, "happy");
    } catch (e) {
      setStatusErr(e instanceof Error ? e.message : String(e));
      onExplain?.("Could not start download — check disk space or network.", "sad");
    }
  };

  const testApiConnection = async () => {
    setTestingApi(true);
    setStatusErr(null);
    setStatusMsg(null);
    try {
      const r = await engine.testProvider({ baseUrl, apiKey, model: apiModel });
      if (r.ok) {
        setStatusMsg(`Connection verified in ${r.latencyMs} ms!`);
        onExplain?.(`API responded in ${r.latencyMs} ms! Click Save & Activate API to use it.`, "celebrating");
      } else {
        setStatusErr(r.error ?? "Connection test failed");
        onExplain?.("The API endpoint rejected that request—check the key or URL.", "sad");
      }
    } catch (e) {
      setStatusErr(e instanceof Error ? e.message : String(e));
    } finally {
      setTestingApi(false);
    }
  };

  const activateApiProvider = async () => {
    if (!baseUrl.trim() || !apiModel.trim()) {
      setStatusErr("Base URL and Model ID are required.");
      return;
    }
    setSavingApi(true);
    setStatusErr(null);
    setStatusMsg(null);
    try {
      const r = await engine.saveProvider({
        id: presetId || "custom-api",
        name: providerName.trim() || "Custom API",
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim() || undefined,
        models: [apiModel.trim()],
        activate: true,
        contextLen
      });
      setStatusMsg(`Saved & activated ${r.activeModel ?? apiModel} (${baseUrl.trim()}).`);
      onExplain?.(`Activated ${apiModel.trim()}! You're ready to benchmark or start building classrooms.`, "celebrating");
      await loadAll();
      onUpdated?.();
    } catch (e) {
      setStatusErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingApi(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      {/* Real Hardware Detection Card */}
      <section
        aria-label="Detected hardware"
        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-title-lg text-light-secondary dark:text-dark-secondary" aria-hidden="true">
              memory
            </span>
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Hardware Scan
              </h2>
              {/* The resolved line is much longer than the placeholder, so this paragraph
                reflowed the whole panel by ~145px when system info landed.
                Reserving the resolved height (and clamping) removes the shift. */}
              <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant min-h-[32px] line-clamp-2">
                {sysLoading
                  ? "Detecting GPU, RAM, CPU, and disk…"
                  : sys
                    ? `${sys.gpu}${sys.vramGb ? ` · ${sys.vramGb} GB VRAM` : ""} · ${sys.ramGb} GB RAM · ${sys.cores} CPU cores${
                        sys.freeDiskGb != null ? ` · ${sys.freeDiskGb} GB disk free` : ""
                      }`
                    : "Unavailable"}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={sysLoading}
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              refresh
            </span>
            <span>{sysLoading ? "Scanning…" : "Re-detect"}</span>
          </button>
        </div>

        {sys && (
          <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            CPU: {sys.cpu} · Active model:{" "}
            <strong className="text-light-on-surface dark:text-dark-on-surface">
              {cfg?.modelName ?? "—"}
            </strong>{" "}
            ({cfg?.activeProviderId === "local-llama" ? "Local llama.cpp" : cfg?.modelBaseUrl ?? "local"})
          </p>
        )}

        {sysErr && (
          <p className="font-mono text-mono-sm text-light-error dark:text-dark-error">{sysErr}</p>
        )}
      </section>

      {/* AI Source Tabs */}
      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Choose Your AI Model
          </h2>
          {/* toggle buttons, not a tablist — there is no tabpanel or arrow-key
                  handling here, so the tab role promised navigation that
                  does not exist */}
          <div
            role="group"
            aria-label="Model source tabs"
            className="inline-flex flex-wrap p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant gap-gutter-xs"
          >
            {[
              { id: "installed" as const, label: `Installed on PC (${installed.length})`, icon: "hard_drive" },
              { id: "download" as const, label: "Compatible Downloads", icon: "download" },
              { id: "apikey" as const, label: "Own AI (API Key)", icon: "key" }
            ].map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTab(t.id);
                    onExplain?.(
                      t.id === "installed"
                        ? "I checked Kitsune, Ollama, LM Studio, and Downloads for ready-to-run models."
                        : t.id === "download"
                          ? "Pick a hardware-matched GGUF and I’ll download and install it directly—no terminal needed."
                          : "Prefer cloud speed or a custom endpoint? Enter your API key locally (stored only on your PC).",
                      "pointing"
                    );
                  }}
                  className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded font-label text-label-sm transition-colors ${
                    active
                      ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm"
                      : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  }`}
                >
                  <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                    {t.icon}
                  </span>
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 1: Existing Local Models */}
        {tab === "installed" && (
          <div className="flex flex-col gap-gutter-sm">
            {scanning && installed.length === 0 ? (
              <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Scanning local folders, Ollama, and LM Studio…
              </p>
            ) : installed.length === 0 ? (
              <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-md">
                <div>
                  <p className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    No local AI models found on this PC yet
                  </p>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Download a hardware-compatible model directly or connect an API key.
                  </p>
                </div>
                <div className="flex gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => setTab("download")}
                    className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
                  >
                    See Compatible Models
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("apikey")}
                    className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    Use API Key
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                {installed.map((m) => {
                  const badge = COMPAT_STYLE[m.compatibility];
                  return (
                    <div
                      key={m.id}
                      onMouseEnter={() => onExplain?.(`${m.name}: ${m.fitLabel} (source: ${m.source}).`)}
                      className={`p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col justify-between gap-gutter-sm ${
                        m.active
                          ? "border-2 border-light-primary dark:border-dark-primary"
                          : "border border-light-outline-variant dark:border-dark-outline-variant"
                      }`}
                    >
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex items-start justify-between gap-gutter-xs">
                          <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface break-all">
                            {m.name}
                          </span>
                          <span className={`font-label text-label-sm px-2 py-0.5 rounded-full shrink-0 ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {m.source} {m.sizeGb != null ? `· ${m.sizeGb} GB` : ""} · {m.fitLabel}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
                        <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary">
                          {m.active ? "Active" : "Ready"}
                        </span>
                        <button
                          type="button"
                          disabled={m.active || selectingId === m.id}
                          onClick={() => void chooseInstalled(m)}
                          className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-45"
                        >
                          {selectingId === m.id ? "Switching…" : m.active ? "In Use" : "Use Model"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Recommended & Downloadable GGUF Models */}
        {tab === "download" && (
          <div className="flex flex-col gap-gutter-sm">
            {dl && dl.state === "downloading" && (
              <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-primary dark:border-dark-primary flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Downloading {dl.filename}… {dl.percent}%
                  </span>
                  <button
                    type="button"
                    onClick={() => void engine.cancelModelDownload().then(setDl)}
                    className="px-gutter-sm py-0.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-error dark:text-dark-error"
                  >
                    Cancel
                  </button>
                </div>
                <div className="h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                  <div
                    className="h-full rounded-full bg-light-secondary dark:bg-dark-secondary transition-all"
                    style={{ width: `${dl.percent}%` }}
                  />
                </div>
                <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {(dl.downloadedBytes / 1024 ** 3).toFixed(2)} / {(dl.totalBytes / 1024 ** 3).toFixed(2)} GB
                  {dl.speedMBps != null ? ` · ${dl.speedMBps} MB/s` : ""}
                  {dl.etaSeconds != null ? ` · ~${dl.etaSeconds}s left` : ""}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              {catalog.map((m) => {
                const badge = COMPAT_STYLE[m.compatibility];
                const isDlThis = dl?.state === "downloading" && dl.id === m.id;
                return (
                  <div
                    key={m.id}
                    onMouseEnter={() => onExplain?.(`${m.name}: ${m.description} (${m.fitLabel}).`)}
                    className={`p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col justify-between gap-gutter-sm ${
                      m.recommended
                        ? "border-2 border-light-secondary dark:border-dark-secondary"
                        : "border border-light-outline-variant dark:border-dark-outline-variant"
                    }`}
                  >
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between gap-gutter-xs flex-wrap">
                        <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                          {m.name}
                        </span>
                        <div className="flex items-center gap-gutter-xs">
                          {m.recommended && (
                            <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
                              Recommended
                            </span>
                          )}
                          <span className={`font-label text-label-sm px-2 py-0.5 rounded-full ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                      </div>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {m.description}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {m.sizeGb} GB · {m.fitLabel}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {!m.enoughDisk && !m.installed ? "Low disk space" : m.installed ? "Downloaded" : "HuggingFace GGUF"}
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(isDlThis) || (dl?.state === "downloading") || (!m.enoughDisk && !m.installed)}
                        onClick={() => void pullModel(m)}
                        className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-45"
                      >
                        {isDlThis ? "Downloading…" : m.installed ? "Use Installed" : `Download (${m.sizeGb} GB)`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 3: Own AI via API Key */}
        {tab === "apikey" && (
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap gap-gutter-xs">
              {API_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPresetId(p.id);
                    setProviderName(p.name);
                    setBaseUrl(p.baseUrl);
                    setApiModel(p.model);
                    onExplain?.(`Loaded ${p.name} defaults—paste your API key and test connectivity.`);
                  }}
                  className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm border transition-colors ${
                    presetId === p.id
                      ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-transparent"
                      : "bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Provider Name
                </label>
                <input
                  type="text"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Model Name
                </label>
                <input
                  type="text"
                  value={apiModel}
                  onChange={(e) => setApiModel(e.target.value)}
                  placeholder="gpt-4o-mini / qwen3:8b"
                  className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Base URL (OpenAI-Compatible)
                </label>
                <input
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  API Key (stored locally on your device only)
                </label>
                <div className="flex gap-gutter-xs">
                  <input
                    type={showKey ? "text" : "password"}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-… (leave empty for local endpoints)"
                    className="flex-1 px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    aria-label="Toggle API key visibility"
                    className="px-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface"
                  >
                    <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                      {showKey ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                disabled={testingApi}
                onClick={() => void testApiConnection()}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container font-label text-label-sm text-light-on-surface dark:text-dark-on-surface disabled:opacity-50"
              >
                {testingApi ? "Testing…" : "Test Connection"}
              </button>
              <button
                type="button"
                disabled={savingApi}
                onClick={() => void activateApiProvider()}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
              >
                {savingApi ? "Saving…" : "Save & Activate API"}
              </button>
            </div>
          </div>
        )}

        {statusMsg && (
          <p className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary">{statusMsg}</p>
        )}
        {statusErr && (
          <p className="font-mono text-mono-sm text-light-error dark:text-dark-error">{statusErr}</p>
        )}
      </section>
    </div>
  );
}
