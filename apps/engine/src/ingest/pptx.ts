/** PPTX ingestion: slide-structured text via the native zip reader. */
import type { Ingestor, IngestResult } from "./types.js";
import { nextId, failed } from "./types.js";
import { readZipEntries, xmlText } from "./zip.js";

export interface PptxExtract {
  text: string;
  slides: { index: number; title: string; text: string }[];
  images: string[]; // media part names (for later placement)
}

export function extractPptx(bytes: Uint8Array): PptxExtract {
  const entries = readZipEntries(bytes);
  const slideParts = [...entries.keys()]
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (slideParts.length === 0) throw new Error("no slides found in pptx");

  const slides = slideParts.map((name, i) => {
    const xml = new TextDecoder().decode(entries.get(name)!);
    const text = xmlText(xml).replace(/\s*\n+\s*/g, "\n").trim();
    return { index: i + 1, title: `Slide ${i + 1}`, text };
  });
  const images = [...entries.keys()].filter((n) => /^ppt\/media\/.+/.test(n));
  const text = slides
    .map((s) => `${s.title}: ${s.text}`)
    .join("\n\n")
    .trim();
  return { text, slides, images };
}

export const pptxIngestor: Ingestor = {
  id: "pptx",
  extensions: [".pptx"],
  mimes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  label: "PowerPoint (PPTX)",
  canHandle: (filename) => /\.pptx$/i.test(filename),
  async ingest({ filename, bytes }): Promise<IngestResult> {
    try {
      const r = extractPptx(bytes);
      return {
        id: nextId(),
        originalName: filename,
        bytes: bytes.byteLength,
        mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        status: "ready",
        needsOcr: false,
        pages: r.slides.length,
        images: r.images.length,
        textChars: r.text.length,
        text: r.text,
        createdAt: new Date().toISOString()
      };
    } catch (err) {
      return failed(filename, "pptx", bytes.byteLength, err instanceof Error ? err.message : String(err));
    }
  }
};