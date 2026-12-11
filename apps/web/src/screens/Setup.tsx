/**
 * Setup arc — the owner's five setup screens ported as one flow:
 * 1 Cold Open (fox + typewriter + 4 demo beats) → 2 Pick Your Room →
 * 3 Hardware & Model → 4 Calibration → 5 What's Possible.
 * Hardware/probe/themes are all wired to the live engine; the fox canvas +
 * typewriter are the mount points for the owner's sprite rig.
 */
import { useEffect, useState } from "react";
import { engine } from "../api/engine";
import { useTeacherEvents } from "../hooks";
import { formatEtaShort } from "../lib/format";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";
import type { ModelProbe } from "@kitsune/core";

const BEATS = [
  { title: "1. Drop a PDF, lecture, or topic", line: "PDFs, slides, YouTube links — I read them all, right here on your machine." },
  { title: "2. I plan the modules", line: "I weigh what past papers actually test, then lay out your course module by module." },
  { title: "3. You answer live questions", line: "Not a video you watch — I ask, you answer, and I teach around what you get wrong." },
  { title: "4. Class begins in minutes", line: "Module 1 starts while the rest keep building in the background." }
];

export function Setup({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(1);
  return (
    <div className="flex-1 overflow-auto">
      {step === 1 && <ColdOpen onNext={() => setStep(2)} />}
      {step === 2 && <PickRoom onNext={() => setStep(3)} />}
      {step === 3 && <HardwareModel onNext={() => setStep(4)} />}
      {step === 4 && <Calibration onNext={() => setStep(5)} />}
      {step === 5 && <WhatsPossible onDone={onDone} />}
    </div>
  );
}

function StepHeader({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <div>
      <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">{eyebrow}</span>
      <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">{title}</h1>
      {sub && <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{sub}</p>}
    </div>
  );
}

/* 1 — Cold Open: fox + typewriter + beats (their mockup) */
function ColdOpen({ onNext }: { onNext: () => void }) {
  const [beat, setBeat] = useState(0);
  const [typed, setTyped] = useState("");
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const beat0 = BEATS[beat] ?? BEATS[0]!;
  const line = beat0.line;

  useEffect(() => {
    setTyped("");
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      setTyped(line.slice(0, i));
      if (i >= line.length) clearInterval(t);
    }, 28);
    return () => clearInterval(t);
  }, [beat]);

  useEffect(() => {
    const t = setInterval(() => setBeat((b) => (b + 1) % BEATS.length), 6500);
    return () => clearInterval(t);
  }, []);

  return (
    <main className="p-gutter-xl max-w-5xl mx-auto w-full flex flex-col justify-center gap-gutter-xl min-h-full">
      <div className="flex items-center justify-between gap-gutter-md">
        <div>
          <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Welcome to Kitsune</span>
          <h1 className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface">Meet your AI study partner.</h1>
        </div>
        <button className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant transition-transform active:scale-95" onClick={onNext}>
          <span className="font-label text-label-lg">Skip Intro</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-gutter-xl items-center">
        <div className="flex flex-col items-center gap-gutter-sm">
          <TeacherSprite state={teacherState} size={168} className="w-42 h-42" />
          <div className="w-full p-gutter-md rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm">
            <p className="font-body text-body-md min-h-[56px]">{typed}</p>
          </div>
        </div>

        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-sm">
            <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Beat {beat + 1} of 4 — {beat0.title.replace(/^\d+\.\s*/, "")}</span>
            <div className="flex items-center gap-gutter-xs">
              {BEATS.map((_, i) => (
                <button key={i} onClick={() => setBeat(i)} aria-label={`Beat ${i + 1}`} className="beat-dot w-2.5 h-2.5 rounded-full" style={{ background: i === beat ? "var(--color-fox)" : "var(--color-light-outline-variant)", border: "none", cursor: "pointer" }} />
              ))}
            </div>
          </div>
          <h2 className="font-headline text-headline-md">{beat0.title}</h2>
          <div className="p-gutter-lg rounded-md border border-dashed flex items-center justify-between gap-gutter-md" style={{ borderColor: "var(--color-fox)", background: "var(--color-light-surface-container)" }}>
            <span className="font-body text-body-md">Your notes become lessons — everything stays on this machine.</span>
            <span className="material-symbols-outlined text-headline-lg" style={{ color: "var(--color-fox)" }} aria-hidden="true">
              {beat === 0 ? "upload_file" : beat === 1 ? "account_tree" : beat === 2 ? "quiz" : "bolt"}
            </span>
          </div>
          <button className="self-start chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={onNext}>
            Continue →
          </button>
        </section>
      </div>
    </main>
  );
}

/* 2 — Pick Your Room (their mockup: two room cards with fox previews) */
function PickRoom({ onNext }: { onNext: () => void }) {
  const [room, setRoom] = useState<"light" | "dark">("dark");
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);
  const apply = (r: "light" | "dark") => {
    setRoom(r);
    document.documentElement.classList.toggle("dark", r === "dark");
  };
  return (
    <main className="p-gutter-xl max-w-5xl mx-auto w-full flex flex-col justify-center gap-gutter-xl min-h-full">
      <StepHeader eyebrow="Room Atmosphere" title="Pick Your Room" sub="Click a room to preview how your fox teacher looks inside it. You can switch anytime." />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        {(["light", "dark"] as const).map((r) => (
          <button
            key={r}
            onClick={() => apply(r)}
            className={`text-left rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md transition-transform duration-state-change hover:-translate-y-0.5 ${
              r === "light" ? "bg-light-surface-container-lowest border-2" : "bg-dark-surface-container-low border-2"
            }`}
            style={{ borderColor: room === r ? "var(--color-fox)" : "var(--color-light-outline-variant)" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-title text-title-lg">{r === "light" ? "Sunlit Study Room" : "Late-Night Chalkboard"}</h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {r === "light" ? "Warm paper surfaces & terracotta ink" : "Cozy espresso surfaces & sage chalk"}
                </p>
              </div>
              {room === r && (
                <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
                  Selected
                </span>
              )}
            </div>
            <div className="rounded-md p-gutter-md flex flex-col items-center gap-gutter-xs" style={{ background: r === "light" ? "var(--color-light-surface-container-low)" : "var(--color-dark-surface)" }}>
              <TeacherSprite state={teacherState} size={136} className="w-34 h-34" />
              <p className="font-label text-label-sm">{r === "light" ? "\u201cBright, crisp, and easy on daytime eyes.\u201d" : "\u201cLow-glare focus for late study sessions.\u201d"}</p>
            </div>
          </button>
        ))}
      </div>
      <button className="self-start chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={onNext}>
        Continue →
      </button>
    </main>
  );
}

/* 3 — Hardware & Model (their mockup: detected hardware + model choice) */
function HardwareModel({ onNext }: { onNext: () => void }) {
  const [sys, setSys] = useState<{ gpu: string; vramGb: number | null; ramGb: number; cpu: string; cores: number } | null>(null);
  const [cfg, setCfg] = useState<{ modelName: string; contextLen: number } | null>(null);
  useEffect(() => {
    engine.systemInfo().then(setSys).catch(() => setSys(null));
    engine.config().then(setCfg).catch(() => setCfg(null));
  }, []);
  return (
    <main className="p-gutter-xl max-w-5xl mx-auto w-full flex flex-col justify-center gap-gutter-xl min-h-full">
      <StepHeader eyebrow="Your Machine" title="Hardware & model" sub="Detected automatically — this is what your teacher runs on." />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg">Detected</h2>
          <div className="flex flex-wrap gap-gutter-sm">
            <span className="chip gauge">{sys?.gpu ?? "no NVIDIA GPU — CPU mode"}</span>
            {sys?.vramGb && <span className="chip gauge">{sys.vramGb} GB VRAM</span>}
            <span className="chip gauge">{sys?.ramGb ?? "?"} GB RAM</span>
            <span className="chip gauge">{sys?.cores ?? "?"} cores</span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            On this size of GPU, the 8B model at 16K context is the sweet spot — it fits and leaves room for your work.
          </p>
        </section>
        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg">Teaching model</h2>
          <div className="rounded p-gutter-md" style={{ background: "var(--color-light-primary-container)", color: "var(--color-light-on-primary-container)" }}>
            <p className="font-label text-label-lg">{cfg?.modelName ?? "loading…"}</p>
            <p className="font-mono text-mono-sm">context {cfg?.contextLen ?? "?"} · local · no API cost</p>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Runs on this machine via llama.cpp. You can add any OpenAI-compatible provider later in Settings.
          </p>
        </section>
      </div>
      <button className="self-start chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={onNext}>
        Looks right →
      </button>
    </main>
  );
}

/* 4 — Calibration (their mockup: the engine test that shows real tok/s) */
function Calibration({ onNext }: { onNext: () => void }) {
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [result, setResult] = useState<ModelProbe & { eta8b16k?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = () => {
    setState("running");
    engine
      .probe()
      .then((r) => {
        setResult(r);
        setState("done");
      })
      .catch((e) => {
        setErr(e instanceof Error ? e.message : String(e));
        setState("error");
      });
  };

  return (
    <main className="p-gutter-xl max-w-5xl mx-auto w-full flex flex-col justify-center gap-gutter-xl min-h-full">
      <StepHeader eyebrow="Step 4 of 5" title="Test the engine" sub="One short run to measure this machine's real speed — the teacher uses it for honest ETAs." />
      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md items-start">
        {state === "idle" && <p className="font-body text-body-md">Takes about a minute.</p>}
        {state === "running" && <p className="font-mono text-mono-sm">measuring…</p>}
        {state === "done" && result && (
          <div className="flex flex-wrap gap-gutter-sm">
            <span className="chip gauge">{result.tokPerSec != null ? `${result.tokPerSec.toFixed(1)} tok/s` : "measured"}</span>
            {result.eta8b16k && <span className="chip gauge">15-scene lesson ≈ {result.eta8b16k}</span>}
          </div>
        )}
        {state === "error" && (
          <p className="font-mono text-mono-sm" style={{ color: "var(--color-dark-error)" }}>
            {err}
          </p>
        )}
        <button className="chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={state === "done" ? onNext : run} disabled={state === "running"}>
          {state === "done" ? "Continue →" : state === "running" ? "Measuring…" : "Run the test"}
        </button>
      </section>
    </main>
  );
}

/* 5 — What's Possible (their mockup: the micro-demo gallery) */
function WhatsPossible({ onDone }: { onDone: () => void }) {
  const teacher = useTeacherEvents();
  return (
    <main className="p-gutter-xl max-w-5xl mx-auto w-full flex flex-col justify-center gap-gutter-xl min-h-full">
      <StepHeader eyebrow="You're all set" title="What your teacher can do" sub="Each of these is a real classroom scene — not a demo." />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        {[
          { icon: "menu_book", title: "Slides with derivations", sub: "Written from your materials" },
          { icon: "quiz", title: "Live questions", sub: "Graded instantly, explained either way" },
          { icon: "smart_display", title: "Video segments", sub: "YouTube clips, chapter-aligned" },
          { icon: "science", title: "Interactive labs", sub: "Simulations you can poke" },
          { icon: "forum", title: "Discussion", sub: "Ask anything mid-class" },
          { icon: "cloud_off", title: "Fully offline", sub: "Nothing leaves this machine" }
        ].map((f) => (
          <div key={f.title} className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
            <span className="material-symbols-outlined text-headline-md" style={{ color: "var(--color-fox)" }} aria-hidden="true">
              {f.icon}
            </span>
            <p className="font-title text-title-lg">{f.title}</p>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{f.sub}</p>
          </div>
        ))}
      </div>
      {teacher?.text && <p className="font-body text-body-md">{teacher.text}</p>}
      <button className="self-start chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} onClick={onDone}>
        Start learning →
      </button>
    </main>
  );
}

export { formatEtaShort };