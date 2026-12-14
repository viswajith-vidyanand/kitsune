/**
 * TeacherSprite — the owner's pixel-art fox rig, rendered from the clean 4×2
 * transparent PNG sheets in /sprites/fox/<state>.png with nearest-neighbor
 * crisp scaling and bottom-center anchoring. Also exports useTypewriter for
 * the fox's speech bubbles across screens.
 */
import { useEffect, useRef, useState } from "react";
import type { TeacherEvent } from "@kitsune/core";

const ANIMATIONS = [
  { id: "idle", isHub: true },
  { id: "sleep", isHub: false },
  { id: "thinking", isHub: false },
  { id: "pointing", isHub: false },
  { id: "shouting", isHub: false },
  { id: "pissed", isHub: false },
  { id: "congratulating", isHub: false },
  { id: "celebrating", isHub: false },
  { id: "happy", isHub: false },
  { id: "sad", isHub: false },
  { id: "disappointed", isHub: false }
] as const;

export type FoxState = (typeof ANIMATIONS)[number]["id"];

const GRID_COLS = 4;
const GRID_ROWS = 2;
const TOTAL_FRAMES = GRID_COLS * GRID_ROWS;
const SHEET = (id: string) => `/sprites/fox/${id}.png`;
const FPS = 8;

/** TeacherEvent → rig state (ui-spec §13 map). */
export function eventToState(e: TeacherEvent | null): FoxState {
  switch (e?.type) {
    case "speech":
      return "happy";
    case "point":
    case "hint":
    case "whiteboard":
    case "spotlight":
    case "effect":
      return "pointing";
    case "ask":
    case "think":
    case "review_last_week":
      return "thinking";
    case "celebrate":
      return "celebrating";
    case "encourage":
      return "disappointed";
    case "check_in":
      return "sleep";
    case "greet":
    case "greet_returning":
    case "summarize":
    case "preview_next":
      return "happy";
    default:
      return "idle";
  }
}

/** Typewriter text component — isolated so typing never re-renders parent screens. */
export function TypewriterText({
  text,
  speedMs = 22,
  className
}: {
  text: string;
  speedMs?: number;
  className?: string;
}) {
  const typed = useTypewriter(text, speedMs);
  return <span className={className}>{typed}</span>;
}

/** Typewriter hook matching the owner's prototype speech bubbles. */
export function useTypewriter(text: string, speedMs = 22): string {
  const [typed, setTyped] = useState(text);
  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !text) {
      setTyped(text);
      return;
    }
    setTyped("");
    let i = 0;
    const t = window.setInterval(() => {
      i += 1;
      setTyped(text.slice(0, i));
      if (i >= text.length) window.clearInterval(t);
    }, speedMs);
    return () => window.clearInterval(t);
  }, [text, speedMs]);
  return typed;
}

export function TeacherSprite({
  state,
  size = 144,
  fps = FPS,
  loop = false,
  className
}: {
  state?: FoxState;
  size?: number;
  fps?: number;
  loop?: boolean;
  className?: string;
}) {
  const [current, setCurrent] = useState<FoxState>(state ?? "idle");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef(0);
  const imagesRef = useRef(new Map<string, HTMLImageElement>());

  useEffect(() => {
    if (!state) return;
    setCurrent(state);
    frameRef.current = 0;
  }, [state]);

  useEffect(() => {
    for (const a of ANIMATIONS) {
      if (imagesRef.current.has(a.id)) continue;
      const img = new Image();
      img.src = SHEET(a.id);
      imagesRef.current.set(a.id, img);
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = 0;
    let acc = 0;

    const draw = () => {
      const img = imagesRef.current.get(current);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (img?.complete && img.naturalWidth > 0) {
        const idx = reduced ? 0 : frameRef.current % TOTAL_FRAMES;
        const col = idx % GRID_COLS;
        const row = Math.floor(idx / GRID_COLS);
        const cellW = img.naturalWidth / GRID_COLS;
        const cellH = img.naturalHeight / GRID_ROWS;
        const scale = Math.min((canvas.width - 8) / cellW, (canvas.height - 8) / cellH);
        const dw = cellW * scale;
        const dh = cellH * scale;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          img,
          col * cellW,
          row * cellH,
          cellW,
          cellH,
          (canvas.width - dw) / 2,
          canvas.height - dh - 2,
          dw,
          dh
        );
      }
    };

    const tick = (t: number) => {
      if (!last) last = t;
      acc += t - last;
      last = t;
      const step = 1000 / fps;
      const anim = ANIMATIONS.find((a) => a.id === current) ?? ANIMATIONS[0]!;
      if (!reduced && acc >= step) {
        acc -= step;
        frameRef.current += 1;
        if (frameRef.current >= TOTAL_FRAMES) {
          if (!anim.isHub && !loop) setCurrent("idle");
          frameRef.current = 0;
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [current, fps, loop]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={`pixel-fox ${className ?? ""}`}
      aria-hidden="true"
    />
  );
}
