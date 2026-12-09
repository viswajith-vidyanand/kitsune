/**
 * Step 4 ingestion tests — fixtures are built inline so tests stay cold-executable
 * (no dependence on the owner's PDF library): a real minimal PDF (correct xref),
 * a real minimal PPTX (zip entries), txt/md bytes, and a garbage-PDF failure path.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { ingestFile, ingestorFor, supportedFormats } from "../src/ingest/registry.js";
import { extractPptx } from "../src/ingest/pptx.js";
import type { IngestResult } from "../src/ingest/types.js";

const enc = new TextEncoder();

/** A valid 1-page PDF with a text layer (offsets computed, not guessed). */
function buildPdf(): Uint8Array {
  const content = "BT /F1 12 Tf 72 720 Td (ECT281 clipper circuit analysis) Tj ET";
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${content.length}>>\nstream\n${content}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xrefStart}\n%%EOF`;
  return enc.encode(pdf);
}

/** A minimal valid .pptx (two slides, text runs) — zip written by hand. */
function buildPptx(): Uint8Array {
  const slide1 = `<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><a:p><a:r><a:t>Wave shaping circuits</a:t></a:r></a:p><a:p><a:r><a:t>Clippers and clampers</a:t></a:r></a:p></p:spTree></p:cSld></p:sld>`;
  const slide2 = `<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><a:p><a:r><a:t>Feedback amplifiers</a:t></a:r></a:p></p:spTree></p:cSld></p:sld>`;
  const contentTypes = `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`;
  const files: [string, string][] = [
    ["[Content_Types].xml", contentTypes],
    ["ppt/slides/slide1.xml", slide1],
    ["ppt/slides/slide2.xml", slide2]
  ];
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, body] of files) {
    const nameB = enc.encode(name);
    const data = deflateRawSync(enc.encode(body));
    const crc = crc32(enc.encode(body));
    const lh = new Uint8Array(30 + nameB.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 8, true); // deflate
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, enc.encode(body).length, true);
    lv.setUint16(26, nameB.length, true);
    lh.set(nameB, 30);
    locals.push(lh, data);
    const ch = new Uint8Array(46 + nameB.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, enc.encode(body).length, true);
    cv.setUint16(28, nameB.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nameB, 46);
    centrals.push(ch);
    offset += lh.length + data.length;
  }
  const cdSize = centrals.reduce((n, c) => n + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const parts = [...locals, ...centrals, eocd];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of parts) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

function crc32(buf: Uint8Array): number {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

test("dispatch: formats registry lists pdf/pptx/txt/md", () => {
  const ids = supportedFormats().map((f) => f.id);
  assert.deepEqual(ids, ["pdf", "pptx", "txt", "md"]);
  assert.ok(ingestorFor("x.PDF", "application/pdf"));
  assert.equal(ingestorFor("x.zip", "application/zip"), undefined);
});

test("txt + md ingest", async () => {
  const r = (await ingestFile({
    filename: "notes.md",
    mime: "text/markdown",
    bytes: enc.encode("# Module 1\nClippers remove half cycles.")
  })) as IngestResult;
  assert.equal(r.status, "ready");
  assert.equal(r.needsOcr, false);
  assert.ok(r.text!.includes("Clippers"));
});

test("pdf ingest: text layer extracted, not flagged as scan", async () => {
  const r = (await ingestFile({ filename: "m1.pdf", mime: "application/pdf", bytes: buildPdf() })) as IngestResult;
  assert.equal(r.status, "ready", r.error);
  assert.equal(r.needsOcr, false);
  assert.equal(r.pages, 1);
  assert.ok(r.text!.includes("ECT281 clipper circuit"));
});

test("pptx: two slides extracted in order via the native zip reader", () => {
  const r = extractPptx(buildPptx(), "deck.pptx");
  assert.equal(r.slides.length, 2);
  assert.ok(r.text.includes("Wave shaping circuits"));
  assert.ok(r.text.includes("Clippers and clampers"));
  assert.ok(r.text.indexOf("Feedback amplifiers") > r.text.indexOf("Clippers and clampers"));
});

test("unsupported type fails with the format list (fail-loud)", async () => {
  const r = (await ingestFile({ filename: "model.zip", mime: "application/zip", bytes: enc.encode("PK") })) as IngestResult;
  assert.equal(r.status, "failed");
  assert.match(r.error!, /unsupported type/);
  assert.match(r.error!, /PDF \(.pdf\)/);
});

test("garbage pdf fails without crashing (extraction error surfaced verbatim)", async () => {
  const r = (await ingestFile({ filename: "broken.pdf", mime: "application/pdf", bytes: enc.encode("not a pdf at all") })) as IngestResult;
  assert.equal(r.status, "failed");
  assert.ok(r.error && r.error.length > 0);
});