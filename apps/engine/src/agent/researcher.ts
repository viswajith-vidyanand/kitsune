/**
 * Web research agent (blueprint Step 10) — zero-cost search + fetch.
 *
 * Tier 1: fetch a known URL and extract the article (readability, already in
 * Step 4b). Tier 2: self-hosted SearXNG as an optional sidecar (config list,
 * 3s timeout, fail-soft). The researcher drafts a source brief that the
 * outline planner consumes as material.
 */
import { ingestWebPage, fetchPage } from "../ingest/web.js";

export interface SearXNGResult {
  title: string;
  url: string;
  snippet: string;
}

/** Query a SearXNG instance; fail-soft to empty (caller degrades gracefully). */
export async function searxSearch(query: string, instance: string): Promise<SearXNGResult[]> {
  try {
    const res = await fetch(`${instance.replace(/\/$/, "")}/search`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ q: query, format: "json" }).toString(),
      signal: AbortSignal.timeout(3000)
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: { title?: string; url?: string; content?: string }[] };
    return (json.results ?? []).slice(0, 5).map((r) => ({
      title: r.title ?? "",
      url: r.url ?? "",
      snippet: (r.content ?? "").slice(0, 200)
    }));
  } catch {
    return [];
  }
}

export interface ResearchBrief {
  query: string;
  sources: { title: string; url: string; chars: number }[];
  text: string;
}

/** Research a topic: search (if configured) → fetch the top hits → brief. */
export async function researchTopic(
  query: string,
  opts: { instances?: string[]; limit?: number } = {}
): Promise<ResearchBrief> {
  const instances = opts.instances ?? [];
  const limit = opts.limit ?? 2;
  let urls: string[] = [];
  for (const inst of instances) {
    const hits = await searxSearch(query, inst);
    urls = hits.map((h) => h.url).filter(Boolean);
    if (urls.length > 0) break;
  }

  const sources: { title: string; url: string; chars: number }[] = [];
  const texts: string[] = [];
  for (const url of urls.slice(0, limit)) {
    const page = await fetchPage(url).catch(() => null);
    if (page && page.length > 200) {
      sources.push({ title: page.title, url, chars: page.length });
      texts.push(`### ${page.title} (${url})\n${page.content.slice(0, 6000)}`);
    }
  }
  return { query, sources, text: texts.join("\n\n") };
}

/** Ingest a single page as a document (the intake link path already does this). */
export const ingestPage = ingestWebPage;