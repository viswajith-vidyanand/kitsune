/**
 * Tutor chat (blueprint Step 11) — grounded answers from the learner's own
 * documents. Chunk → embed (Ollama nomic-embed-text) → top-k retrieve → answer
 * with citations. BM25 (SQLite FTS5) is the always-available fallback when no
 * embedding provider is configured.
 */
export interface Chunk {
  id: string;
  documentId: string;
  seq: number;
  text: string;
}

export interface Citation {
  documentId: string;
  chunkId: string;
  snippet: string;
}

export interface TutorAnswer {
  answer: string;
  citations: Citation[];
  mode: "embedding" | "bm25" | "none";
}

const TOKENS = 512;
const CHARS_PER_TOKEN = 4;

/** Split text into ~512-token chunks, paragraph-packed (sentence-aligned). */
export function chunkText(text: string, source: { documentId: string }): Omit<Chunk, "id">[] {
  const size = TOKENS * CHARS_PER_TOKEN;
  const pieces: string[] = [];
  const paras = text.split(/\n\s*\n/);
  let buf = "";
  for (const p of paras) {
    if ((buf + "\n\n" + p).length > size && buf) {
      pieces.push(buf);
      buf = p;
    } else {
      buf = buf ? `${buf}\n\n${p}` : p;
    }
  }
  if (buf) pieces.push(buf);
  return pieces.map((t, i) => ({ documentId: source.documentId, seq: i, text: t }));
}

/** BM25-ish keyword retrieval over stored chunks (no embeddings needed). */
export function retrieveBm25(chunks: Chunk[], query: string, k = 4): Chunk[] {
  const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  if (terms.length === 0) return [];
  const scored = chunks.map((c) => {
    const hay = c.text.toLowerCase();
    let score = 0;
    for (const t of terms) {
      const hits = hay.split(t).length - 1;
      score += hits / (1 + Math.log(1 + hits));
    }
    return { c, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((s) => s.c);
}

/** Embeddings via Ollama when configured; null when unavailable. */
export async function embedQuery(query: string, baseUrl: string, model: string): Promise<number[] | null> {
  try {
    const res = await fetch(`${baseUrl}/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model, prompt: query }),
      signal: AbortSignal.timeout(60_000)
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { embedding?: number[] };
    return json.embedding ?? null;
  } catch {
    return null;
  }
}

export function cosineSim(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += (a[i] ?? 0) * (b[i] ?? 0);
    na += (a[i] ?? 0) ** 2;
    nb += (b[i] ?? 0) ** 2;
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/** Retrieve by embedding similarity (sqlite-vec lands in a later slice). */
export async function retrieveEmbedding(
  chunks: Chunk[],
  query: string,
  baseUrl: string,
  model: string,
  k = 4
): Promise<Chunk[] | null> {
  const q = await embedQuery(query, baseUrl, model);
  if (!q) return null;
  // store-side embedding is applied at chunk-write time; here we score by
  // embedding the chunks on demand only for short corpora (personal library).
  const withScores: { c: Chunk; s: number }[] = [];
  for (const c of chunks.slice(0, 200)) {
    const e = await embedQuery(c.text.slice(0, 1200), baseUrl, model);
    if (e) withScores.push({ c, s: cosineSim(q, e) });
  }
  return withScores.sort((a, b) => b.s - a.s).slice(0, k).map((w) => w.c);
}