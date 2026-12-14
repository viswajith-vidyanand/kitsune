/** one-shot: install the freshly built Kitsune, launch it, verify it lives. */
import { existsSync } from "node:fs";
import { execSync, spawn } from "node:child_process";
import path from "node:path";

const INSTALL_DIR = path.join(process.env.LOCALAPPDATA, "Kitsune");
const EXE = path.join(INSTALL_DIR, "kitsune.exe");
const INSTALLER = "C:/Users/Asus/dev/kitsune/apps/desktop/src-tauri/target/release/bundle/nsis/Kitsune_0.1.0_x64-setup.exe";

if (!existsSync(INSTALLER)) {
  console.error("installer not found:", INSTALLER);
  process.exit(1);
}

console.log("1) installing (silent, per-user)…");
execSync(`"${INSTALLER}" /S`, { stdio: "inherit" });
await new Promise((r) => setTimeout(r, 5000));
if (!existsSync(EXE)) {
  console.error("kitsune.exe not found after install — expected", EXE);
  process.exit(1);
}
console.log("   installed →", INSTALL_DIR);

console.log("2) resource layout check (the Rust supervisor expects these)…");
for (const rel of ["tools/llama-server.exe", "engine/engine.cjs", "node/node.exe", "skills", "migrations/001_init.sql"]) {
  console.log(`   ${existsSync(path.join(INSTALL_DIR, rel)) ? "✓" : "✗ MISSING"} ${rel}`);
}

console.log("3) stopping dev servers so ports 8080/8781 are free…");
try {
  execSync(
    'powershell -NoProfile -Command "Get-Process -Name llama-server -ErrorAction SilentlyContinue | Stop-Process -Force; Get-NetTCPConnection -LocalPort 8080,8781 -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -ne 0 } | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"'
  );
} catch {}

console.log("4) launching the installed app…");
spawn(EXE, [], { detached: true, stdio: "ignore" }).unref();

console.log("5) waiting for its sidecars (model load ~1 min)…");
const http = (url, timeoutMs = 4000) =>
  fetch(url, { signal: AbortSignal.timeout(timeoutMs) }).then((r) => r.json()).catch(() => null);

let llama = null;
let engine = null;
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 5000));
  if (!llama) llama = await http("http://127.0.0.1:8080/health");
  if (!engine) engine = await http("http://127.0.0.1:8781/health");
  if (llama && engine) {
    console.log(`   ✓ llama-server up  ✓ engine up (after ~${(i + 1) * 5}s)`);
    break;
  }
}

console.log("\n6) the installed app's own engine, answering real routes:");
const lessons = await http("http://127.0.0.1:8781/api/lessons");
console.log("   lessons:", Array.isArray(lessons?.lessons) ? `${lessons.lessons.length} (${lessons.lessons[0]?.title ?? "—"})` : "FAILED");
const skills = await http("http://127.0.0.1:8781/api/skills");
console.log("   skills:", skills?.skills?.length ? skills.skills.map((s) => s.id).join(", ") : "FAILED");
const cfg = await http("http://127.0.0.1:8781/api/config");
console.log("   config:", cfg?.modelName ? `${cfg.modelName} ctx ${cfg.contextLen}` : "FAILED");

console.log(llama && engine ? "\nINSTALLED APP IS LIVE" : "\nsidecars did not answer — check %LOCALAPPDATA%/dev.kitsune.app/logs");