/**
 * Setup arc — ported 1:1 from the owner's 5-step setup screens:
 *   1 Cold Open (fox + typewriter + 4 interactive demo beats)
 *   2 Pick Your Room (Sunlit Study Room vs Late-Night Chalkboard live cards)
 *   3 Hardware & Model (model picker + context slider + tools + hover-explaining fox)
 *   4 Calibration (live engine probe + 3 metric cards + re-run)
 *   5 What's Possible (3 playable micro-demos + fox reaction strip)
 */
import { useEffect, useState } from "react";
import { engine } from "../api/engine";
import { formatEtaShort } from "../lib/format";
import { TeacherSprite, TypewriterText, type FoxState } from "../components/TeacherSprite";
import type { ModelProbe } from "@kitsune/core";

const COLD_BEATS: {
  eyebrow: string;
  title: string;
  mood: FoxState;
  speech: string;
}[] = [
  {
    eyebrow: "Beat 1 of 4 · Drop Any Material",
    title: "1. Drop a PDF, lecture, or topic",
    mood: "happy",
    speech: "“Hi! Drop any PDF, video, or topic and I’ll build a classroom around it.”"
  },
  {
    eyebrow: "Beat 2 of 4 · Paper Slide Board",
    title: "2. Slides fly in like paper on a board",
    mood: "pointing",
    speech: "“I break dense chapters into crisp visual slides—no walls of text.”"
  },
  {
    eyebrow: "Beat 3 of 4 · 20s Video Segments",
    title: "3. Watch exact 20s video segments",
    mood: "idle",
    speech: "“We jump right to the exact 20-second clip you need, transcript synced.”"
  },
  {
    eyebrow: "Beat 4 of 4 · End-of-Module Quiz",
    title: "4. Unlock live checks with instant verdicts",
    mood: "celebrating",
    speech: "“Finish the lesson to unlock the quiz and earn your mastery stamp!”"
  }
];

export function Setup({
  step,
  onStepChange,
  isDark,
  onSelectRoom,
  onDone
}: {
  step: number;
  onStepChange: (s: number) => void;
  isDark: boolean;
  onSelectRoom: (r: "light" | "dark") => void;
  onDone: () => void;
}) {
  return (
    <div className="flex-1 overflow-auto">
      {step === 1 && <ColdOpen onNext={() => onStepChange(2)} onSkip={() => onStepChange(2)} />}
      {step === 2 && (
        <PickRoom
          isDark={isDark}
          onSelectRoom={onSelectRoom}
          onBack={() => onStepChange(1)}
          onNext={() => onStepChange(3)}
        />
      )}
      {step === 3 && <HardwareModel onBack={() => onStepChange(2)} onNext={() => onStepChange(4)} />}
      {step === 4 && <Calibration onBack={() => onStepChange(3)} onNext={() => onStepChange(5)} />}
      {step === 5 && <WhatsPossible onDone={onDone} />}
    </div>
  );
}

/* 1 — Cold Open */
function ColdOpen({ onNext, onSkip }: { onNext: () => void; onSkip: () => void }) {
  const [beat, setBeat] = useState(0);
  const current = COLD_BEATS[beat] ?? COLD_BEATS[0]!;

  return (
    <main className="flex-1 p-gutter-xl max-w-5xl mx-auto w-full flex flex-col gap-gutter-xl my-auto">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Welcome to Kitsune</span>
          <h1 className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface">
            Meet your AI study partner.
          </h1>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform active:scale-95"
        >
          <span className="font-label text-label-lg">Skip Intro</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-gutter-xl items-center">
        <div className="flex flex-col items-center gap-gutter-sm">
          <TeacherSprite state={current.mood} loop size={168} className="w-42 h-42" />
          <div className="w-full p-gutter-md rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm">
            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface min-h-[56px]">
              <TypewriterText text={current.speech} speedMs={22} />
            </p>
          </div>
        </div>

        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-sm">
            <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">{current.eyebrow}</span>
            <div className="flex items-center gap-gutter-xs">
              {COLD_BEATS.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setBeat(i)}
                  aria-label={`Beat ${i + 1}`}
                  className={`w-2.5 h-2.5 rounded-full transition-colors ${
                    i === beat
                      ? "bg-light-primary dark:bg-dark-primary"
                      : "bg-light-outline-variant dark:bg-dark-outline-variant"
                  }`}
                />
              ))}
            </div>
          </div>

          {beat === 0 && (
            <div className="panel-enter flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{current.title}</h2>
              <div className="p-gutter-lg rounded-md border border-dashed border-light-primary dark:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-md">
                  <span className="material-symbols-outlined text-headline-lg text-light-primary dark:text-dark-primary" aria-hidden="true">
                    description
                  </span>
                  <div>
                    <p className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      Attention_Is_All_You_Need.pdf
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      15 pages · Extracted locally
                    </p>
                  </div>
                </div>
                <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                  Ready
                </span>
              </div>
            </div>
          )}

          {beat === 1 && (
            <div className="paper-slide-enter flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{current.title}</h2>
              <div className="p-gutter-lg rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary">
                  Slide 1 · Self-Attention
                </span>
                <p className="font-body text-body-lg text-light-on-surface dark:text-dark-on-surface">
                  Every token compares its Query against every other token’s Key to decide what matters most.
                </p>
              </div>
            </div>
          )}

          {beat === 2 && (
            <div className="paper-slide-enter flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{current.title}</h2>
              <div className="p-gutter-lg rounded-md bg-light-inverse-surface dark:bg-dark-surface-container-lowest text-light-inverse-on-surface dark:text-dark-on-surface flex items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-md">
                  <span
                    className="material-symbols-outlined text-headline-lg text-light-inverse-primary dark:text-dark-primary"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    play_circle
                  </span>
                  <div>
                    <p className="font-title text-title-lg">Matrix Multiply Intuition</p>
                    <p className="font-mono text-mono-sm opacity-80">04:10 – 04:30 · Synced transcript</p>
                  </div>
                </div>
                <span className="font-mono text-mono-sm">0:20</span>
              </div>
            </div>
          )}

          {beat === 3 && (
            <div className="paper-slide-enter flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{current.title}</h2>
              <div className="p-gutter-lg rounded-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-between gap-gutter-md">
                <div>
                  <p className="font-title text-title-lg">Correct! Scaled dot-product prevents huge softmax logits.</p>
                  <p className="font-body text-body-md">Sequential mastery unlocks the next module automatically.</p>
                </div>
                <span
                  className="material-symbols-outlined text-headline-lg"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  verified
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              disabled={beat === 0}
              onClick={() => setBeat((b) => Math.max(0, b - 1))}
              className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform active:scale-95 disabled:opacity-45"
            >
              <span className="font-label text-label-lg">Previous Beat</span>
            </button>
            <button
              type="button"
              onClick={() => (beat === COLD_BEATS.length - 1 ? onNext() : setBeat((b) => b + 1))}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
            >
              <span className="font-label text-label-lg">
                {beat === COLD_BEATS.length - 1 ? "Pick Your Room" : "Next Beat"}
              </span>
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}

/* 2 — Pick Your Room */
function PickRoom({
  isDark,
  onSelectRoom,
  onBack,
  onNext
}: {
  isDark: boolean;
  onSelectRoom: (r: "light" | "dark") => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const room = isDark ? "dark" : "light";

  return (
    <main className="flex-1 p-gutter-xl max-w-5xl mx-auto w-full flex flex-col gap-gutter-xl my-auto">
      <div>
        <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Room Atmosphere</span>
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Pick Your Room</h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Click a room to preview how your fox teacher looks inside it. You can switch anytime.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        {/* Light Room Card */}
        <button
          type="button"
          aria-pressed={room === "light"}
          onClick={() => onSelectRoom("light")}
          className={`text-left rounded-lg bg-light-surface-container-lowest border-2 p-gutter-lg shadow-sm flex flex-col gap-gutter-md transition-transform duration-state-change hover:-translate-y-0.5 ${
            room === "light" ? "border-light-primary" : "border-light-outline-variant"
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface">Sunlit Study Room</h2>
              <p className="font-body text-body-md text-light-on-surface-variant">Warm paper surfaces &amp; terracotta ink</p>
            </div>
            {room === "light" && (
              <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                Selected
              </span>
            )}
          </div>
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col items-center gap-gutter-xs">
            <TeacherSprite state="happy" loop size={136} className="w-34 h-34" />
            <p className="font-label text-label-sm text-light-on-surface bg-light-surface-container-lowest px-gutter-md py-gutter-xs rounded border border-light-outline-variant">
              “Bright, crisp, and easy on daytime eyes.”
            </p>
          </div>
        </button>

        {/* Dark Room Card */}
        <button
          type="button"
          aria-pressed={room === "dark"}
          onClick={() => onSelectRoom("dark")}
          className={`text-left rounded-lg bg-dark-surface-container-low border-2 p-gutter-lg shadow-sm flex flex-col gap-gutter-md transition-transform duration-state-change hover:-translate-y-0.5 ${
            room === "dark" ? "border-dark-primary" : "border-dark-outline-variant"
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-title text-title-lg text-dark-on-surface">Late-Night Chalkboard</h2>
              <p className="font-body text-body-md text-dark-on-surface-variant">Cozy espresso surfaces &amp; sage chalk</p>
            </div>
            {room === "dark" && (
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-sm">
                Selected
              </span>
            )}
          </div>
          <div className="rounded-md bg-dark-surface border border-dark-outline-variant p-gutter-md flex flex-col items-center gap-gutter-xs">
            <TeacherSprite state="congratulating" loop size={136} className="w-34 h-34" />
            <p className="font-label text-label-sm text-dark-on-surface bg-dark-surface-container px-gutter-md py-gutter-xs rounded border border-dark-outline-variant">
              “Low-glare focus for late study sessions.”
            </p>
          </div>
        </button>
      </div>

      <div className="flex items-center justify-between pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
        <button
          type="button"
          onClick={onBack}
          className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform active:scale-95"
        >
          <span className="font-label text-label-lg">Back</span>
        </button>
        <button
          type="button"
          onClick={onNext}
          className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
        >
          <span className="font-label text-label-lg">Use This Room</span>
          <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </div>
    </main>
  );
}

/* 3 — Hardware & Model Setup (with §18 hover/focus explaining fox) */
function HardwareModel({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const [sys, setSys] = useState<{ gpu: string; vramGb: number | null; ramGb: number; cpu: string; cores: number } | null>(
    null
  );
  const [cfg, setCfg] = useState<{ modelName: string; contextLen: number } | null>(null);
  const [selectedModel, setSelectedModel] = useState<"primary" | "deep">("primary");
  const [ctxStep, setCtxStep] = useState<1 | 2 | 3>(2);
  const [tools, setTools] = useState({ whisper: true, pdf: true, ocr: true });
  const [explain, setExplain] = useState(
    "“Hover or focus any option on the left and I’ll explain what it does for your machine.”"
  );
  const [foxMood, setFoxMood] = useState<FoxState>("thinking");

  useEffect(() => {
    engine.systemInfo().then(setSys).catch(() => setSys(null));
    engine
      .config()
      .then((c) => {
        setCfg(c);
        setCtxStep(c.contextLen <= 8192 ? 1 : c.contextLen >= 32768 ? 3 : 2);
      })
      .catch(() => setCfg(null));
  }, []);

  const ctxLabel =
    ctxStep === 1 ? "8K tokens · Fastest" : ctxStep === 3 ? "32K tokens · Max Memory" : "16K tokens · Balanced";

  const say = (line: string, mood: FoxState = "pointing") => {
    setFoxMood(mood);
    setExplain(`“${line}”`);
  };

  return (
    <main className="flex-1 p-gutter-xl max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Engine Configuration</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Hardware &amp; Model Setup
          </h1>
        </div>

        <div className="px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-title-lg text-light-secondary dark:text-dark-secondary" aria-hidden="true">
            memory
          </span>
          <div>
            <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
              Detected: {sys?.gpu && sys.gpu !== "unknown" ? sys.gpu : sys?.cpu ?? "Local CPU"} · {sys?.ramGb ?? "?"} GB RAM
            </p>
            <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {sys?.vramGb ? `${sys.vramGb} GB VRAM · GPU acceleration ready` : `${sys?.cores ?? "?"} CPU cores`}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-gutter-lg items-start">
        <div className="flex flex-col gap-gutter-md">
          {/* 1. Model Picker */}
          <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">1. Choose Teaching Model</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  setSelectedModel("primary");
                  say(
                    `${cfg?.modelName ?? "8B Q4"} fits comfortably in local memory—fast slide generation and snappy quiz grading.`
                  );
                }}
                onMouseEnter={() =>
                  say(
                    `${cfg?.modelName ?? "8B Q4"} fits comfortably in local memory—fast slide generation and snappy quiz grading.`
                  )
                }
                onFocus={() =>
                  say(
                    `${cfg?.modelName ?? "8B Q4"} fits comfortably in local memory—fast slide generation and snappy quiz grading.`
                  )
                }
                className={`text-left p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-gutter-xs transition-colors ${
                  selectedModel === "primary"
                    ? "border-2 border-light-primary dark:border-dark-primary"
                    : "border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {cfg?.modelName ?? "qwen3-8b (Q4)"}
                  </span>
                  <span className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary">Recommended</span>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Local · zero API cost
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedModel("deep");
                  say("14B-class reasoning gives deeper math & code derivations, at slightly slower tokens/sec.");
                }}
                onMouseEnter={() =>
                  say("14B-class reasoning gives deeper math & code derivations, at slightly slower tokens/sec.")
                }
                onFocus={() =>
                  say("14B-class reasoning gives deeper math & code derivations, at slightly slower tokens/sec.")
                }
                className={`text-left p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-gutter-xs transition-colors ${
                  selectedModel === "deep"
                    ? "border-2 border-light-primary dark:border-dark-primary"
                    : "border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Qwen-2.5-14B (Q4)
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Deep
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Configure custom model in Settings
                </span>
              </button>
            </div>
          </section>

          {/* 2. Context Window */}
          <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                2. Context Window (Speed vs. Memory)
              </h2>
              <span className="font-mono text-mono-md text-light-primary dark:text-dark-primary tabular-nums">{ctxLabel}</span>
            </div>
            <input
              type="range"
              min={1}
              max={3}
              value={ctxStep}
              onChange={(e) => {
                const v = Number(e.target.value) as 1 | 2 | 3;
                setCtxStep(v);
                say(
                  v === 1
                    ? "8K keeps things ultra-snappy for short notes and quick quizzes."
                    : v === 3
                      ? "32K reads giant chapters at once—great for heavy textbooks if VRAM allows."
                      : "16K context holds ~30 PDF pages in working memory without slowing down slide generation.",
                  "happy"
                );
              }}
              onMouseEnter={() =>
                say("16K context holds ~30 PDF pages in working memory without slowing down slide generation.")
              }
              onFocus={() => say("16K context holds ~30 PDF pages in working memory without slowing down slide generation.")}
              className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
              aria-label="Context window size"
            />
            <div className="flex justify-between font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span>8K (Fastest)</span>
              <span>16K (Balanced)</span>
              <span>32K (Max Memory)</span>
            </div>
          </section>

          {/* 3. Local Tools Checklist */}
          <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">3. Local Tools Checklist</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
              {[
                {
                  key: "whisper" as const,
                  label: "Whisper Audio",
                  hint: "Whisper transcribes YouTube & lecture audio locally with timestamps."
                },
                {
                  key: "pdf" as const,
                  label: "PDF Parser",
                  hint: "Extracts text, equations, and slide structure from dropped PDFs and PPTX."
                },
                {
                  key: "ocr" as const,
                  label: "Scanned OCR",
                  hint: "Flags image-only scanned textbook PDFs that need OCR before planning."
                }
              ].map((t) => (
                <label
                  key={t.key}
                  onMouseEnter={() => say(t.hint)}
                  onFocus={() => say(t.hint)}
                  className="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-gutter-sm cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={tools[t.key]}
                    onChange={(e) => setTools((prev) => ({ ...prev, [t.key]: e.target.checked }))}
                    className="rounded text-light-primary focus:ring-light-primary"
                  />
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{t.label}</span>
                </label>
              ))}
            </div>
          </section>
        </div>

        {/* Hover/Focus Explaining Fox Teacher */}
        <aside className="flex flex-col items-center gap-gutter-xs">
          <TeacherSprite state={foxMood} loop size={156} className="w-39 h-39" />
          <div className="w-full p-gutter-md rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm">
            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface min-h-[76px]">
              <TypewriterText text={explain} speedMs={16} />
            </p>
          </div>
        </aside>
      </div>

      <div className="flex items-center justify-between pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
        <button
          type="button"
          onClick={onBack}
          className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform active:scale-95"
        >
          <span className="font-label text-label-lg">Back</span>
        </button>
        <button
          type="button"
          onClick={onNext}
          className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
        >
          <span className="font-label text-label-lg">Continue to Calibration</span>
          <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </div>
    </main>
  );
}

/* 4 — Calibration */
function Calibration({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [result, setResult] = useState<(ModelProbe & { eta8b16k?: string }) | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    engine
      .cachedProbe()
      .then((c) => {
        if (c.cached) {
          setResult(c.cached);
          setState("done");
        }
      })
      .catch(() => {});
  }, []);

  const run = () => {
    setState("running");
    setErr(null);
    engine
      .probe()
      .then((r) => {
        setResult(r);
        setState("done");
      })
      .catch((e) => {
        // the raw message ("fetch failed") tells the user nothing — name the cause
        const raw = e instanceof Error ? e.message : String(e);
        setErr(
          /fetch failed|network|econnrefused/i.test(raw)
            ? "The model server isn't reachable. Start llama-server (port 8080) and run the test again — ETAs stay honest until it's measured."
            : raw
        );
        setState("error");
      });
  };

  const bubbleText =
    state === "running"
      ? "“Warming up your local engine kernels…”"
      : state === "error"
        ? "“Engine isn’t responding right now—you can continue and test later in Settings.”"
        : result?.tokPerSec != null
          ? `“${result.tokPerSec.toFixed(1)} tok/s! Plenty of signal for honest ETAs.”`
          : "“Click Test the Engine to measure your real local speed.”";

  return (
    <main className="flex-1 p-gutter-xl max-w-4xl mx-auto w-full flex flex-col gap-gutter-xl my-auto">
      <div className="text-center flex flex-col items-center gap-gutter-xs">
        <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Engine Benchmark</span>
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Test the Engine</h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
          We’ll run a quick warm-up prompt so your classroom ETAs match your real machine speed.
        </p>
      </div>

      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm grid grid-cols-1 md:grid-cols-[200px_1fr] gap-gutter-xl items-center">
        <div className="flex flex-col items-center gap-gutter-xs">
          <TeacherSprite state={state === "done" ? "celebrating" : state === "error" ? "sad" : "thinking"} loop size={156} className="w-39 h-39" />
          <div className="w-full p-gutter-sm rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center">
            <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
              <TypewriterText text={bubbleText} speedMs={20} />
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Throughput
              </span>
              <p className="font-headline text-headline-md text-light-secondary dark:text-dark-secondary tabular-nums">
                {state === "running"
                  ? "Measuring…"
                  : result?.tokPerSec != null
                    ? `${result.tokPerSec.toFixed(1)} tok/s`
                    : "—"}
              </p>
            </div>
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                First Token
              </span>
              <p className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {result?.ttftMs != null ? `${Math.round(result.ttftMs)} ms` : "—"}
              </p>
            </div>
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                15-Scene ETA
              </span>
              <p className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {result?.eta8b16k ?? (result?.tokPerSec ? formatEtaShort(Math.round((15 * 2500) / result.tokPerSec)) : "—")}
              </p>
            </div>
          </div>

          <div className="h-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
            <div
              className={`h-full rounded-full bg-light-secondary dark:bg-dark-secondary transition-all duration-slide-enter ${
                state === "done" ? "w-full" : state === "running" ? "w-1/2" : "w-0"
              }`}
            />
          </div>

          {err && (
            <p className="font-mono text-mono-sm text-light-error dark:text-dark-error">{err}</p>
          )}

          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {result?.model ?? "Local model"} · {result?.contextLen ?? 16384} ctx
            </span>
            <button
              type="button"
              onClick={run}
              disabled={state === "running"}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform active:scale-95 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                refresh
              </span>
              <span className="font-label text-label-lg">
                {state === "running" ? "Running…" : state === "done" ? "Re-run Test" : "Run Test"}
              </span>
            </button>
          </div>
        </div>
      </section>

      <div className="flex items-center justify-between pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
        <button
          type="button"
          onClick={onBack}
          className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform active:scale-95"
        >
          <span className="font-label text-label-lg">Back</span>
        </button>
        <button
          type="button"
          onClick={onNext}
          className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95"
        >
          <span className="font-label text-label-lg">Continue to Micro-Demos</span>
          <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </div>
    </main>
  );
}

/* 5 — What's Possible */
function WhatsPossible({ onDone }: { onDone: () => void }) {
  const [line, setLine] = useState("“Click any micro-demo above to preview it, or jump straight into your Library.”");
  const [mood, setMood] = useState<FoxState>("congratulating");

  const DEMOS = [
    {
      icon: "picture_as_pdf",
      color: "text-light-primary dark:text-dark-primary",
      title: "PDF → Slide Deck",
      desc: "Watch a 12-page paper turn into 4 visual slides with key equations.",
      demo: "“Extracted 4 slides & 2 diagrams locally—zero cloud API calls!”",
      mood: "pointing" as FoxState
    },
    {
      icon: "smart_display",
      color: "text-light-secondary dark:text-dark-secondary",
      title: "YouTube Slicer",
      desc: "Pinpoints exact 20–90s clips from long lectures with synced transcripts.",
      demo: "“Found 3 key segments + auto-generated exit checks!”",
      mood: "happy" as FoxState
    },
    {
      icon: "verified",
      color: "text-light-tertiary dark:text-dark-tertiary",
      title: "Adaptive Quizzes",
      desc: "Unlock end-of-module checks with instant verdicts and weak-spot tracking.",
      demo: "“Weak-spot markers carry right into your next Module Plan!”",
      mood: "celebrating" as FoxState
    }
  ];

  return (
    <main className="flex-1 p-gutter-xl max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg my-auto">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Optional Tour</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">What’s Possible</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Try any playable micro-demo below before stepping into your Library.
          </p>
        </div>
        <button
          type="button"
          onClick={onDone}
          className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform active:scale-95"
        >
          <span className="font-label text-label-lg">Skip to Library</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
        {DEMOS.map((d) => (
          <article
            key={d.title}
            className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-sm">
              <span className={`material-symbols-outlined text-headline-lg ${d.color}`} aria-hidden="true">
                {d.icon}
              </span>
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{d.title}</h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{d.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMood(d.mood);
                setLine(d.demo);
              }}
              className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-transform active:scale-95"
            >
              <span className="font-label text-label-lg">Run Micro-Demo</span>
            </button>
          </article>
        ))}
      </div>

      <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-lg">
        <div className="flex items-center gap-gutter-md flex-1 min-w-60">
          <TeacherSprite state={mood} loop size={96} className="w-24 h-24 shrink-0" />
          <p className="font-body text-body-lg text-light-on-surface dark:text-dark-on-surface">
            <TypewriterText text={line} speedMs={18} />
          </p>
        </div>
        <button
          type="button"
          onClick={onDone}
          className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95 shrink-0"
        >
          <span className="font-label text-label-lg">Enter Library</span>
          <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </div>
    </main>
  );
}
