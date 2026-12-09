/**
 * PDF ingestion (unpdf 3.0, MIT, pure-JS, runs in the Node sidecar).
 *
 * The gate that matters for KTU material: image-only scans return EMPTY text
 * (never throw) — `inspectPages` per page gives textLength / invisibleTextLength /
 * imageCoverage, and the heuristic `textLength - invisibleTextLength < 20 &&
 * imageCoverage > 0.8` flips `needsOcr`. The UI shows the chip; the RapidOCR
 * opt-in (later slice) renders the page and reads it.
 */
import { extractText, extractTextItems, inspectPages } from "unpdf";
import type { Ingestor, IngestResult } from "./types.js";
import { nextId, failed } from "./types.js";

const SCAN_TEXT_FLOOR = 20;
const SCAN_IMAGE_COVERAGE = 0.8;

export interface PageFacts {
  page: number;
  textLength: number;
  invisibleTextLength: number;
  imageCoverage: number;
  isScan: boolean;
}

export async function inspectPdfPages(bytes: Uint8Array): Promise<PageFacts[]> {
  const raw = (await inspectPages(bytes)) as unknown;
  // inspectPages returns per-page facts; normalise defensively across shapes
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr.map((p, i) => {
    const r = p as Record<string, number>;
    const textLength = r.textLength ?? r.textChars ?? 0;
    const invisible = r.invisibleTextLength ?? r.invisibleTextChars ?? 0;
    const imageCoverage = r.imageCoverage ?? 0;
    return {
      page: i + 1,
      textLength,
      invisibleTextLength: invisible,
      imageCoverage,
      isScan: textLength - invisible < SCAN_TEXT_FLOOR && imageCoverage > SCAN_IMAGE_COVERAGE
    };
  });
}

export async function extractPdfText(bytes: Uint8Array): Promise<{ text: string; pages: number }> {
  const { text, totalPages } = await extractText(bytes);
  return { text: Array.isArray(text) ? text.join("\n\n") : text, pages: totalPages };
}

export const pdfIngestor: Ingestor = {
  id: "pdf",
  extensions: [".pdf"],
  mimes: ["application/pdf"],
  label: "PDF",
  canHandle: (filename, mime) => /\.pdf$/i.test(filename) || mime === "application/pdf",
  async ingest({ filename, bytes }): Promise<IngestResult> {
    try {
      // PDF.js detaches the buffer it is given: hand each pass its own copy so
      // neither the caller's buffer nor the other pass is affected.
      const facts = await inspectPdfPages(bytes.slice()).catch(() => [] as PageFacts[]);
      const { text, pages } = await extractPdfText(bytes.slice());
      const scans = facts.filter((f) => f.isScan).length;
      const imageOnly = pages > 0 && text.trim().length === 0;
      return {
        id: nextId(),
        originalName: filename,
        bytes: bytes.byteLength,
        mime: "application/pdf",
        status: "ready",
        needsOcr: scans > 0 || imageOnly,
        pages,
        images: scans,
        textChars: text.length,
        text,
        mediaKind: "document",
        createdAt: new Date().toISOString()
      };
    } catch (err) {
      return failed(filename, "application/pdf", bytes.byteLength, err instanceof Error ? err.message : String(err));
    }
  }
};

/** Table-detection helper for Step 7 (positioned text items; used by the scene builder). */
export async function extractPdfItems(bytes: Uint8Array) {
  return (await extractTextItems(bytes)) as unknown;
}