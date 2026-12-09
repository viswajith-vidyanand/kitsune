/** Step 6 smoke: upload a real PDF → POST /api/plan → outline + queue + ETA. */
import { readFile } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.LEARNSMITH_ENGINE_URL ?? "http://127.0.0.1:8781";
const PDF = process.argv[2] ?? "C:/Users/Asus/Pictures/notes/minor/feedback-in-amplifiers.pdf";

const bytes = await readFile(PDF);
const up = await fetch(`${BASE}/api/documents`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    filename: path.basename(PDF),
    mime: "application/pdf",
    bytesBase64: bytes.toString("base64")
  })
});
const doc = await up.json();
console.log(`[smoke] upload: ${up.status} id=${doc.id} pages=${doc.pages} needsOcr=${doc.needsOcr} textChars=${doc.textChars}`);
if (doc.error) console.log("[smoke] upload error:", doc.error);

const started = Date.now();
const res = await fetch(`${BASE}/api/plan`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  signal: AbortSignal.timeout(15 * 60 * 1000),
  body: JSON.stringify({
    requirement: "Teach me ECT281 Electronic Circuits for the KTU minor exam, all 4 modules, exam-focused",
    documentIds: [doc.id],
    mode: process.env.PLAN_MODE ?? "planner"
  })
});
const plan = await res.json();
console.log(`[smoke] plan: ${res.status} in ${((Date.now() - started) / 1000).toFixed(0)}s source=${plan.source}`);
console.log(JSON.stringify(plan.manifest ?? plan.error, null, 2));
if (plan.outline) {
  console.log("\n[smoke] outline:");
  for (const m of plan.outline.modules) {
    console.log(`  ${m.title} — ${m.scenes.map((s: { type: string; title: string }) => `${s.type}:${s.title}`).join(", ")}`);
  }
}
console.log("\n[smoke] eta:", JSON.stringify(plan.eta));