/** Ingestor contract — every source type produces the same Document shape. */

export type ExtractionStatus = "queued" | "extracting" | "ready" | "failed";

export interface IngestResult {
  id: string;
  originalName: string;
  bytes: number;
  mime: string;
  status: ExtractionStatus;
  /** true when a PDF scanned pages — UI shows the chip, RapidOCR opt-in handles it */
  needsOcr: boolean;
  pages?: number;
  images?: number;
  textChars?: number;
  text?: string;
  error?: string;
  sourceUrl?: string;
  mediaKind?: "document" | "media";
  createdAt: string;
}

export interface Ingestor {
  id: string;
  extensions: string[];
  mimes: string[];
  /** Human-readable name for extraction badges. */
  label: string;
  canHandle(filename: string, mime: string): boolean;
  ingest(input: { filename: string; mime: string; bytes: Uint8Array; sourceUrl?: string }): Promise<IngestResult>;
}

let counter = 0;
export function nextId(prefix = "ing"): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}`;
}

export function failed(filename: string, mime: string, bytes: number, error: string): IngestResult {
  return {
    id: nextId(),
    originalName: filename,
    bytes,
    mime,
    status: "failed",
    needsOcr: false,
    error,
    createdAt: new Date().toISOString()
  };
}