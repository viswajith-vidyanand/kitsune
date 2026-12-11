/**
 * TeacherSprite â€” the owner's fox rig, ported from
 * design/stitch_character_sprite_animation_frames/fox_sprite_animations/code.html.
 *
 * 11 canvas animations, each a 4Ã—2 frame strip. The rig auto-returns to the idle
 * hub after a non-hub animation plays through (their behavior, preserved).
 * The engine's TeacherEvent stream drives the state (ui-spec Â§13 mapping).
 */
import { useEffect, useRef, useState } from "react";
import type { TeacherEvent } from "@kitsune/core";

/** 4Ã—2 grid rects, fractional, exactly as in the owner's rig. */
const GRID4X2: [number, number, number, number][] = [
  [0.0, 0.03, 0.25, 0.49],
  [0.25, 0.03, 0.25, 0.49],
  [0.5, 0.03, 0.25, 0.49],
  [0.75, 0.03, 0.25, 0.49],
  [0.0, 0.5, 0.25, 0.49],
  [0.25, 0.5, 0.25, 0.49],
  [0.5, 0.5, 0.25, 0.49],
  [0.75, 0.5, 0.25, 0.49]
];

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

/** TeacherEvent â†’ rig state (ui-spec Â§13 map). */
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

const SHEET = (id: string) => `/sprites/fox/${id}.png`;
const FPS = 8;

export function TeacherSprite({
  state,
  size = 144,
  className
}: {
  state?: FoxState;
  size?: number;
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

  // preload all sheets once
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
    let raf = 0;
    let last = 0;
    let acc = 0;

    const tick = (t: number) => {
      if (!last) last = t;
      acc += t - last;
      last = t;
      const step = 1000 / FPS;
      if (acc >= step) {
        acc -= step;
        frameRef.current += 1;
        const anim = ANIMATIONS.find((a) => a.id === current)!;
        // auto-return to the idle hub after a non-hub animation finishes (their behavior)
        if (!anim.isHub && frameRef.current >= GRID4X2.length) {
          setCurrent("idle");
          frameRef.current = 0;
        } else if (anim.isHub && frameRef.current >= GRID4X2.length) {
          frameRef.current = 0;
        }
      }
      const anim = ANIMATIONS.find((a) => a.id === current)!;
      const img = imagesRef.current.get(current);
      const rect = GRID4X2[frameRef.current % GRID4X2.length];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (img?.complete && img.naturalWidth > 0) {
        const [rx, ry, rw, rh] = rect;
        ctx.drawImage(
          img,
          rx * img.naturalWidth,
          ry * img.naturalHeight,
          rw * img.naturalWidth,
          rh * img.naturalHeight,
          0,
          0,
          canvas.width,
          canvas.height
        );
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [current]);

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