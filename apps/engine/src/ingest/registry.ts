/** Ingestor dispatch — one entry point, per-type handlers, uniform results. */
import type { Ingestor, IngestResult } from "./types.js";
import { failed } from "./types.js";
import { pdfIngestor } from "./pdf.js";
import { pptxIngestor } from "./pptx.js";
import { txtIngestor, mdIngestor } from "./text.js";

export const INGESTORS: Ingestor[] = [pdfIngestor, pptxIngestor, txtIngestor, mdIngestor];

export function ingestorFor(filename: string, mime: string): Ingestor | undefined {
  return INGESTORS.find((i) => i.canHandle(filename, mime));
}

export function supportedFormats(): { id: string; label: string; extensions: string[] }[] {
  return INGESTORS.map((i) => ({ id: i.id, label: i.label, extensions: i.extensions }));
}

/** Ingest any supported file; unsupported types fail loudly with the format list. */
export async function ingestFile(input: {
  filename: string;
  mime: string;
  bytes: Uint8Array;
  sourceUrl?: string;
}): Promise<IngestResult> {
  const ingestor = ingestorFor(input.filename, input.mime);
  if (!ingestor) {
    return failed(
      input.filename,
      input.mime,
      input.bytes.byteLength,
      `unsupported type (${input.mime || "unknown"}) — supported: ${supportedFormats()
        .map((f) => `${f.label} (${f.extensions.join(" ")})`)
        .join(", ")}`
    );
  }
  return ingestor.ingest(input);
}