/** one-shot: launch the installed Kitsune and verify its sidecars answer */
import { execSync, spawn } from "node:child_process";
import path from "node:path";

const EXE = path.join(process.env.LOCALAPPDATA, "Kitsune", "kitsune.exe");

console.log("1) stopping dev servers so 8080/8781 are free…");
try {
  execSync(
    'powershell -NoProfile -Command "Get-Process -Name llama-server -ErrorAction SilentlyContinue | Stop-Process -Force; Get-NetTCPConnection -LocalPort 8080,8781 -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -ne 0 } | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"',
    { stdio: "pipe" }
  );
} catch {}

console.log("2) launching:", EXE);
spawn(EXE, [], { detached: true, stdio: "ignore" }).unref();

console.log("3) waiting for sidecars (model load ~1-2 min)…");
const http = (url, timeoutMs = 4000) =>
  fetch(url, { signal: AbortSignal.timeout(timeoutMs) }).then((r) => r.json()).catch(() => null);

let llama = null;
let engine = null;
for (let i = 0; i < 72; i++) {
  await new Promise((r) => setTimeout(r, 5000));
  if (!llama) llama = await http("http://127.0.0.1:8080/health");
  if (!engine) engine = await http("http://127.0.0.1:8781/health");
  if (llama && engine) {
    console.log(`   ✓ llama-server up  ✓ engine up (after ~${(i + 1) * 5}s)`);
    break;
  }
}

console.log("\n4) the installed app's engine, answering real routes:");
const lessons = await http("http://127.0.0.1:8781/api/lessons");
console.log("   lessons:", Array.isArray(lessons?.lessons) ? `${lessons.lessons.length} (${lessons.lessons[0]?.title ?? "—"})` : "FAILED");
const skills = await http("http://127.0.0.1:8781/api/skills");
console.log("   skills:", skills?.skills?.length ? skills.skills.map((s) => s.id).join(", ") : "FAILED");
const cfg = await http("http://127.0.0.1:8781/api/config");
console.log("   config:", cfg?.modelName ? `${cfg.modelName} ctx ${cfg.contextLen} · ${cfg.modelBaseUrl}` : "FAILED");
const probe = await http("http://127.0.0.1:8781/api/model/probe");
console.log("   cached probe:", probe?.cached ? `${probe.cached.tokPerSec} tok/s (measured ${new Date(probe.cached.measuredAt).toLocaleDateString()})` : "none cached");
const tutor = await fetch("http://127.0.0.1:8781/api/tutor/chat", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ question: "what is feedback in an amplifier" }),
  signal: AbortSignal.timeout(60_000)
}).then((r) => r.json()).catch(() => null);
console.log("   tutor:", tutor?.citations?.length ? `${tutor.citations.length} citations · "${String(tutor.answer).slice(0, 80)}…"` : "FAILED");

console.log(llama && engine ? "\nINSTALLED APP IS LIVE ✓" : "\nsidecars did not answer — check %LOCALAPPDATA%/dev.kitsune.app/logs");