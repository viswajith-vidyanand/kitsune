/**
 * Minimal ZIP reader (Node-native, zero deps) — for PPTX/OOXML files.
 * Parses the central directory and inflates stored/deflated entries.
 * (The @openmaic/importer package is browser-API-bound: DOMMatrix/Path2D — it cannot
 * run inside the Node sidecar, which is why this exists.)
 */
import { inflateRawSync } from "node:zlib";

export function readZipEntries(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // find End Of Central Directory (signature 0x06054b50) from the tail
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file (no EOCD)");
  const cdCount = view.getUint16(eocd + 10, true);
  let cdOffset = view.getUint32(eocd + 16, true);

  const entries = new Map<string, Uint8Array>();
  for (let i = 0; i < cdCount; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localOffset = view.getUint32(cdOffset + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));

    // local header → actual data offset
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(dataStart, dataStart + compressedSize);
    entries.set(name, method === 0 ? raw.slice() : inflateRawSync(raw));
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Text of every `<a:t>` run inside an XML part. */
export function xmlText(xml: string): string {
  const out: string[] = [];
  const re = /<a:t>([\s\S]*?)<\/a:t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out.push(decodeXml(m[1] ?? ""));
  return out.join("");
}

export function decodeXml(s: string): string {
  // & LAST: decoding it first would re-encode the entities produced by the
  // other replacements. Every mapping must actually change the text — these
  // used to be identity mappings, so ingested slide text showed literal
  // `&`/`<` to the learner.
  return s
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&/g, "&amp;");
}