/**
 * The knowledge graph — derived, never stored (learnharness: "edges are never
 * stored — derived from chains on every read"; same discipline here).
 *
 * Nodes are what the app actually knows: classrooms, their modules, and the
 * scenes that each teach ONE objective — plus the learner's weak spots as
 * first-class nodes so the map shows WHERE understanding broke.
 * Edges are structural (lesson → module → scene) and semantic (scenes across
 * classrooms that teach the same topic — knowledge carrying over).
 *
 * Deliberately NOT a mastery engine: node strength is only ever evidence from
 * the learner's own answers (correct / miss / unvisited).
 */
import type { EngineStorage } from "../storage.js";
import type { ReviewSpot } from "@kitsune/core";
import { collectReviewSpots } from "./review.js";

export type NodeKind = "lesson" | "module" | "scene" | "weak";
export type NodeStrength = "strong" | "weak" | "unvisited";

export interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  /** parent in the structural tree (a module's lesson, a scene's module) */
  parent: string | null;
  lessonId: string;
  strength: NodeStrength;
  /** how many times the learner engaged with this scene */
  engagements: number;
  /** for weak nodes: their own words, so the map explains the miss */
  reasoning?: string;
  confidence?: "guessing" | "unsure" | "confident";
}

export interface GraphEdge {
  source: string;
  target: string;
  /** structure = the lesson's own tree · carry = the same topic in another classroom */
  kind: "structure" | "carry";
}

export interface KnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  counts: { lessons: number; modules: number; scenes: number; visited: number; weak: number };
}

const STOP = new Set(["the", "a", "an", "of", "and", "or", "in", "on", "for", "to", "with", "is", "are", "how", "why", "what", "which"]);

/** Significant words of a title — the raw material for "same topic" matching. */
export function topicTokens(title: string): string[] {
  return [
    ...new Set(
      title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2 && !STOP.has(w))
    )
  ];
}

/** How many significant words two titles share — the "same topic" test. */
export function topicOverlap(a: string, b: string): number {
  const sb = new Set(topicTokens(b));
  return topicTokens(a).filter((t) => sb.has(t)).length;
}

export function buildGraph(storage: EngineStorage): KnowledgeGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  const progress = (storage.progress.all() ?? []) as {
    lessonId: string;
    sceneId: string;
    completed: number;
    correct: number | null;
    confidence: number | null;
  }[];
  // Keys carry the lesson: scene ids come straight from the planner, so two
  // classrooms planned from similar requirements reuse ids like "m1-scene-1".
  // Keying by sceneId alone meant one classroom's correct/weak answer rendered
  // on the SAME-NUMBERED scene of a different classroom.
  const evidenceByScene = new Map<string, { correct: number | null; confidence: number | null }>();
  const engagements = new Map<string, number>();
  for (const p of progress) {
    const key = `${p.lessonId}:${p.sceneId}`;
    evidenceByScene.set(key, { correct: p.correct, confidence: p.confidence });
    engagements.set(key, (engagements.get(key) ?? 0) + 1);
  }

  const lessons = (storage.lessons.list() as { id: string; title: string; createdAt?: string }[])
    .slice()
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? "") || a.id.localeCompare(b.id));
  for (const lesson of lessons) {
    const full = storage.lessons.get(lesson.id) as
      | { dsl?: { modules?: { id: string; title: string; scenes?: { id: string; type: string; title: string }[] }[] } }
      | undefined;
    const modules = full?.dsl?.modules ?? [];
    const isLesson = lesson.id.startsWith("les_");
    // skip outline-only records that never became classrooms
    if (!isLesson && modules.length === 0) continue;

    nodes.push({ id: lesson.id, kind: "lesson", label: lesson.title, parent: null, lessonId: lesson.id, strength: "unvisited", engagements: 0 });
    for (const m of modules) {
      const moduleId = `${lesson.id}:${m.id}`;
      nodes.push({ id: moduleId, kind: "module", label: m.title, parent: lesson.id, lessonId: lesson.id, strength: "unvisited", engagements: 0 });
      edges.push({ source: lesson.id, target: moduleId, kind: "structure" });
      for (const s of m.scenes ?? []) {
        const sceneId = `${moduleId}:${s.id}`;
        // the app writes progress with the scene's own id, under its lesson
        const ev = evidenceByScene.get(`${lesson.id}:${s.id}`);
        const strength: NodeStrength = ev?.correct === 1 ? "strong" : ev?.correct === 0 ? "weak" : "unvisited";
        nodes.push({
          id: sceneId,
          kind: "scene",
          label: s.title,
          parent: moduleId,
          lessonId: lesson.id,
          strength,
          engagements: engagements.get(`${lesson.id}:${s.id}`) ?? 0
        });
        edges.push({ source: moduleId, target: sceneId, kind: "structure" });
      }
    }
  }

  // semantic edges: the same topic taught in more than one place. Matched by
  // shared significant words (not exact titles) so "Negative feedback loops"
  // and "negative feedback loops, again" still link.
  //
  // Indexed by token, not all-pairs: tokenizing b inside the inner loop made
  // this O(n²·tokens), and with a few hundred scenes GET /api/graph took
  // seconds per read. Now each pair is only examined if they already share a
  // word, so the work scales with actual topic overlap.
  const sceneNodesForCarry = nodes.filter((n) => n.kind === "scene");
  const byToken = new Map<string, GraphNode[]>();
  for (const n of sceneNodesForCarry) {
    for (const t of new Set(topicTokens(n.label))) {
      const list = byToken.get(t);
      if (list) list.push(n);
      else byToken.set(t, [n]);
    }
  }
  const sharedWords = new Map<string, number>();
  for (const list of byToken.values()) {
    if (list.length < 2) continue; // a token nobody shares can never make an edge
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
        sharedWords.set(key, (sharedWords.get(key) ?? 0) + 1);
      }
    }
  }
  for (const [key, count] of sharedWords) {
    if (count < 2) continue;
    const [source, target] = key.split("|") as [string, string];
    edges.push({ source, target, kind: "carry" });
  }

  // weak spots as their own nodes, hung off the scene (or lesson) that produced them
  const spots: ReviewSpot[] = collectReviewSpots(storage);
  const knownIds = new Set(nodes.map((n) => n.id));
  const sceneNodes = nodes.filter((n) => n.kind === "scene");
  for (const [i, s] of spots.entries()) {
    // find the scene node for this spot: same lesson, matching label
    const host = sceneNodes.find((n) => n.lessonId === s.lessonId && n.label === s.sceneTitle);
    nodes.push({
      id: `weak:${i}:${s.lessonId}:${s.sceneId}`,
      kind: "weak",
      label: s.sceneTitle,
      parent: host?.id ?? s.lessonId,
      lessonId: s.lessonId,
      strength: "weak",
      engagements: 1,
      reasoning: s.reasoning ?? undefined,
      confidence: s.confidence ?? undefined
    });
    const anchor = host?.id ?? s.lessonId;
    if (knownIds.has(anchor)) edges.push({ source: anchor, target: `weak:${i}:${s.lessonId}:${s.sceneId}`, kind: "structure" });
  }

  const scenes = nodes.filter((n) => n.kind === "scene");
  return {
    nodes,
    edges,
    counts: {
      lessons: nodes.filter((n) => n.kind === "lesson").length,
      modules: nodes.filter((n) => n.kind === "module").length,
      scenes: scenes.length,
      visited: scenes.filter((n) => n.strength !== "unvisited").length,
      weak: spots.length
    }
  };
}