/**
 * KnowledgeGraph — the owner's "knowledge that carries forward", drawn.
 *
 * Dependency-free by design (the app stays lean and offline): a small
 * deterministic force simulation over SVG — radial structure per lesson,
 * repulsion between siblings, carry-edges pulled shorter. It settles (no
 * requestAnimationFrame burn), pans, zooms, and clicking a scene node plays
 * that scene's classroom.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphEdge, GraphNode, KnowledgeGraph } from "@kitsune/core";

const RADIUS: Record<GraphNode["kind"], number> = { lesson: 26, module: 16, scene: 9, weak: 7 };
const LABEL_MIN_ZOOM = 0.55;

/** A seeded pseudo-random source — same graph, same layout, every time. */
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Placed extends GraphNode {
  x: number;
  y: number;
}

/** Deterministic layout: lessons on a circle, children spiralling inside. */
function place(graph: KnowledgeGraph): Placed[] {
  const rng = makeRng(1337);
  const lessons = graph.nodes.filter((n) => n.kind === "lesson");
  const out: Placed[] = [];
  const R = Math.max(160, lessons.length * 95);
  lessons.forEach((l, i) => {
    const a = (i / Math.max(lessons.length, 1)) * Math.PI * 2 - Math.PI / 2;
    out.push({ ...l, x: Math.cos(a) * R, y: Math.sin(a) * R });
  });
  const byParent = new Map<string, GraphNode[]>();
  for (const n of graph.nodes) {
    if (!n.parent) continue;
    const list = byParent.get(n.parent) ?? [];
    list.push(n);
    byParent.set(n.parent, list);
  }
  const placed = new Map<string, Placed>(out.map((n) => [n.id, n]));
  // breadth-first ring placement so trees never overlap. Weak nodes are placed
  // by their own loop below (they hang off an anchor, not the tree walk).
  const queue = out.map((n) => n.id);
  while (queue.length) {
    const id = queue.shift()!;
    const parent = placed.get(id)!;
    const kids = (byParent.get(id) ?? []).filter((k) => k.kind !== "weak");
    const ring = RADIUS[parent.kind] + 44;
    kids.forEach((k, i) => {
      const a = (i / Math.max(kids.length, 1)) * Math.PI * 2 + (rng() - 0.5) * 0.4;
      const r = ring + (k.kind === "scene" ? 26 : 0);
      const p: Placed = { ...k, x: parent.x + Math.cos(a) * r, y: parent.y + Math.sin(a) * r };
      out.push(p);
      placed.set(k.id, p);
      queue.push(k.id);
    });
  }
  // weak nodes hang near their anchor
  for (const n of graph.nodes.filter((n) => n.kind === "weak")) {
    const anchor = n.parent ? placed.get(n.parent) : undefined;
    const base = anchor ?? { x: 0, y: 0 };
    const a = rng() * Math.PI * 2;
    out.push({ ...n, x: base.x + Math.cos(a) * 46, y: base.y + Math.sin(a) * 46 });
  }
  // a node must appear exactly once — duplicate ids crash React's keying
  const seen = new Set<string>();
  return out.filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
}

/** A few relaxation passes — enough to un-overlap, cheap enough to run on render. */
function relax(nodes: Placed[], edges: GraphEdge[], passes = 90): Placed[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (let pass = 0; pass < passes; pass++) {
    // repulsion between every pair (n is small: tens of nodes)
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]!;
        const b = nodes[j]!;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) {
          dx = (i - j) * 0.7;
          dy = (i - j) * 0.7;
          d2 = 1;
        }
        const min = RADIUS[a.kind] + RADIUS[b.kind] + 12;
        const d = Math.sqrt(d2);
        if (d < min * 2.6) {
          const push = (min * 2.6 - d) / d * 0.22;
          a.x += dx * push;
          a.y += dy * push;
          b.x -= dx * push;
          b.y -= dy * push;
        }
      }
    }
    // springs along the structure
    for (const e of edges) {
      const a = byId.get(e.source);
      const b = byId.get(e.target);
      if (!a || !b) continue;
      const target = e.kind === "carry" ? 150 : RADIUS[a.kind] + RADIUS[b.kind] + 30;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.max(Math.hypot(dx, dy), 1);
      const f = (d - target) / d * 0.14;
      a.x += dx * f;
      a.y += dy * f;
      b.x -= dx * f;
      b.y -= dy * f;
    }
  }
  return nodes;
}

// These MUST be theme-flipping aliases (see app.css): an SVG presentation
// attribute is not a CSS property Tailwind's dark: variant can reach, so the
// literal light tokens here rendered the whole map as a white block in dark mode.
const STRENGTH_COLOR: Record<GraphNode["strength"], string> = {
  strong: "var(--color-sage)",
  weak: "var(--color-honey)",
  unvisited: "var(--kg-node)"
};

export function KnowledgeGraphView({
  graph,
  onPlayScene,
  height = 520
}: {
  graph: KnowledgeGraph;
  onPlayScene?: (lessonId: string) => void;
  height?: number;
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hover, setHover] = useState<Placed | null>(null);
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  /** set when a pointer moved far enough to count as a drag, not a click */
  const panned = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const nodes = useMemo(() => relax(place(graph), graph.edges), [graph]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  useEffect(() => {
    // keep the graph centred when it changes shape
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }, [graph]);

  // React registers onWheel passive, so e.preventDefault() inside it is a no-op
  // that logs "Unable to preventDefault inside passive event listener invocation"
  // on every wheel tick. The handler is attached natively as non-passive instead.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => Math.min(3, Math.max(0.3, z * (e.deltaY < 0 ? 1.12 : 0.89))));
    };
    svg.addEventListener("wheel", handler, { passive: false });
    return () => svg.removeEventListener("wheel", handler);
  }, []);

  if (nodes.length === 0) {
    return (
      <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl text-center" style={{ height }}>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          No classrooms yet — build one and the map of what you know appears here.
        </p>
      </div>
    );
  }

  return (
    <div className="relative rounded-lg border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden">
      <svg
        ref={svgRef}
        width="100%"
        height={height}
        viewBox="-400 -300 800 600"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
          panned.current = false;
          (e.target as Element).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const travelled =
            Math.abs(e.clientX - drag.current.x) + Math.abs(e.clientY - drag.current.y);
          // once the pointer has actually travelled, a later click on a node
          // must not navigate — a pan that starts and ends on a scene used to
          // open that classroom by accident
          if (travelled > 4) panned.current = true;
          setPan({
            x: drag.current.panX + (e.clientX - drag.current.x) * 0.6,
            y: drag.current.panY + (e.clientY - drag.current.y) * 0.6
          });
        }}
        onPointerUp={() => (drag.current = null)}
        style={{ cursor: drag.current ? "grabbing" : "grab", touchAction: "none", background: "var(--kg-canvas)" }}
      >
        <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
          {graph.edges.map((e, i) => {
            const a = byId.get(e.source);
            const b = byId.get(e.target);
            if (!a || !b) return null;
            return (
              <line
                key={`${e.source}->${e.target}:${i}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={e.kind === "carry" ? "var(--color-sage)" : "var(--kg-line)"}
                strokeWidth={e.kind === "carry" ? 1.6 : 1}
                strokeDasharray={e.kind === "carry" ? "5 4" : undefined}
                opacity={e.kind === "carry" ? 0.9 : 0.5}
              />
            );
          })}
          {nodes.map((n) => (
            <g
              key={n.id}
              transform={`translate(${n.x} ${n.y})`}
              onPointerEnter={() => setHover(n)}
              onPointerLeave={() => setHover((h) => (h?.id === n.id ? null : h))}
              onClick={() => {
                // a drag that ended on this node is not a click
                if (!panned.current && n.kind === "scene") onPlayScene?.(n.lessonId);
              }}
              style={{ cursor: n.kind === "scene" ? "pointer" : "default" }}
            >
              <circle
                r={RADIUS[n.kind] + (hover?.id === n.id ? 3 : 0)}
                fill={n.kind === "weak" ? "var(--color-honey)" : STRENGTH_COLOR[n.strength]}
                fillOpacity={n.kind === "lesson" ? 0.9 : n.kind === "module" ? 0.55 : 0.85}
                stroke={n.kind === "weak" ? "var(--kg-weak-ring)" : "var(--kg-line)"}
                strokeWidth={1}
              />
              {zoom >= LABEL_MIN_ZOOM && n.kind !== "scene" && (
                <text
                  y={RADIUS[n.kind] + 12}
                  textAnchor="middle"
                  fontSize={n.kind === "lesson" ? 11 : 9}
                  fill="var(--kg-text)"
                  style={{ pointerEvents: "none", paintOrder: "stroke", stroke: "var(--kg-canvas)", strokeWidth: 3 }}
                >
                  {n.label.length > 26 ? `${n.label.slice(0, 25)}…` : n.label}
                </text>
              )}
              {n.kind === "weak" && <title>{`${n.label} — you said: ${n.reasoning ?? "?"}`}</title>}
            </g>
          ))}
        </g>
      </svg>

      {/* legend + readout */}
      <div className="absolute top-gutter-sm left-gutter-sm flex flex-wrap items-center gap-gutter-sm rounded bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-lowest/90 px-gutter-sm py-gutter-xs">
        {(["lesson", "module", "scene", "weak"] as const).map((k) => (
          <span key={k} className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span
              aria-hidden="true"
              className="inline-block rounded-full"
              style={{
                width: RADIUS[k] * 1.4,
                height: RADIUS[k] * 1.4,
                background: k === "weak" ? "var(--color-honey)" : k === "lesson" ? "var(--kg-node)" : "var(--color-sage)",
                opacity: k === "scene" ? 0.85 : 0.7
              }}
            />
            {k === "weak" ? "needs repair" : k}
          </span>
        ))}
      </div>
      <div className="absolute bottom-gutter-sm right-gutter-sm font-mono text-mono-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums text-right">
        <div>
          {graph.counts.lessons} rooms · {graph.counts.modules} modules · {graph.counts.scenes} scenes
        </div>
        <div>
          {graph.counts.visited} answered · {graph.counts.weak} to repair
        </div>
        <div className="opacity-70">drag to pan · scroll to zoom · click a scene to open it</div>
      </div>
      {hover && (
        <div className="absolute top-gutter-sm right-gutter-sm max-w-[220px] rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm">
          <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{hover.label}</p>
          {hover.kind === "weak" && hover.reasoning && (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">“{hover.reasoning}”</p>
          )}
        </div>
      )}
    </div>
  );
}