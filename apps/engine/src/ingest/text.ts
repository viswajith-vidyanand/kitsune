/** Plain text + markdown ingestion. */
import type { Ingestor, IngestResult } from "./types.js";
import { nextId } from "./types.js";

const decoder = new TextDecoder("utf-8", { fatal: false });

function make(kind: "txt" | "md"): Ingestor {
  return {
    id: kind,
    extensions: kind === "txt" ? [".txt"] : [".md", ".markdown"],
    mimes: kind === "txt" ? ["text/plain"] : ["text/markdown"],
    label: kind === "txt" ? "Plain text" : "Markdown",
    canHandle: (filename) =>
      kind === "txt" ? /\.txt$/i.test(filename) : /\.(md|markdown)$/i.test(filename),
    async ingest({ filename, bytes }): Promise<IngestResult> {
      const text = decoder.decode(bytes);
      return {
        id: nextId(),
        originalName: filename,
        bytes: bytes.byteLength,
        mime: kind === "md" ? "text/markdown" : "text/plain",
        status: "ready",
        needsOcr: false,
        textChars: text.length,
        text,
        createdAt: new Date().toISOString()
      };
    }
  };
}

export const txtIngestor = make("txt");
export const mdIngestor = make("md");