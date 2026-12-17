/**
 * Web page ingestion (blueprint Step 4, decisions D15/D8): fetch → readability →
 * clean text + metadata. Tier-2 (JS-heavy/anti-bot pages) escalates to the
 * Scrapling sidecar in the next slice; tier-1 needs no Python at all.
 */
import { parseHTML } from "linkedom";
import { Readability } from "@mozilla/readability";
import { nextId, failed, type IngestResult } from "./types.js";

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface PageExtract {
  title: string;
  byline: string | null;
  excerpt: string | null;
  content: string; // plain text of the article body
  length: number;
}

/** Extract the readable article from an HTML string (no network). */
export function extractReadable(html: string, url: string): PageExtract {
  const { document } = parseHTML(html);
  Object.defineProperty(document, "documentURI", { value: url, configurable: true });
  const reader = new Readability(document as unknown as Document);
  const article = reader.parse();
  if (!article || !article.content) {
    return { title: document.title ?? url, byline: null, excerpt: null, content: "", length: 0 };
  }
  // strip tags to plain text (the generation pipeline wants text, not HTML)
  const { document: doc2 } = parseHTML(`<div id="c">${article.content}</div>`);
  const text = (doc2.getElementById("c")?.textContent ?? "").replace(/\s*\n+\s*/g, "\n\n").trim();
  return {
    title: article.title ?? url,
    byline: article.byline ?? null,
    excerpt: article.excerpt ?? null,
    content: text,
    length: text.length
  };
}

/** How much page we will pull into memory: past this, say so instead of
 *  buffering an unbounded `res.text()` into a sidecar's heap. */
const MAX_PAGE_BYTES = 8 * 1024 * 1024;

/** Fetch a page (real browser headers) and extract its article. */
export async function fetchPage(
  url: string,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<PageExtract> {
  const res = await fetchImpl(url, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36",
      accept: "text/html,application/xhtml+xml"
    },
    redirect: "follow",
    // no timeout → a slow/hung host left the whole ingest request unresolved
    signal: AbortSignal.timeout(60_000)
  });
  if (!res.ok) throw new Error(`fetch ${url} → HTTP ${res.status}`);
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > MAX_PAGE_BYTES) {
    throw new Error(`page is too large to ingest (${Math.round(declared / 1024 / 1024)} MB)`);
  }
  const html = await res.text();
  if (html.length > MAX_PAGE_BYTES) {
    throw new Error(`page is too large to ingest (${Math.round(html.length / 1024 / 1024)} MB)`);
  }
  return extractReadable(html, url);
}

export async function ingestWebPage(
  url: string,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<IngestResult> {
  try {
    const page = await fetchPage(url, fetchImpl);
    if (page.length < 40) {
      return failed(url, "text/html", 0, "page has almost no readable text (JS-rendered? needs the Scrapling tier)");
    }
    return {
      id: nextId(),
      originalName: page.title,
      bytes: 0,
      mime: "text/html",
      status: "ready",
      needsOcr: false,
      textChars: page.length,
      text: page.content,
      sourceUrl: url,
      createdAt: new Date().toISOString()
    };
  } catch (err) {
    return failed(url, "text/html", 0, err instanceof Error ? err.message : String(err));
  }
}