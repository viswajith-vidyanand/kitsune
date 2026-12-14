#!/usr/bin/env node
/**
 * The gate — one command that proves the repo is green before any agent claims
 * a task is done (harness: verification is the only evidence).
 *
 *   pnpm check          (or: node scripts/check.mjs)
 *
 * Runs, in order: engine typecheck → engine tests → web typecheck → web build →
 * Rust tests. Any failure stops the run and exits non-zero.
 */
import { execSync } from "node:child_process";

const steps = [
  ["engine typecheck", "pnpm --filter @kitsune/engine typecheck"],
  ["engine tests", "pnpm --filter @kitsune/engine test"],
  ["web typecheck", "pnpm --filter web typecheck"],
  ["web build", "pnpm --filter web build"],
  ["rust tests", "cd apps/desktop/src-tauri && cargo test --quiet"]
];

let failed = 0;
for (const [name, cmd] of steps) {
  process.stdout.write(`▸ ${name} … `);
  try {
    execSync(cmd, { stdio: "pipe", cwd: new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") });
    console.log("ok");
  } catch (e) {
    failed++;
    console.log("FAILED");
    const out = `${e.stdout ?? ""}${e.stderr ?? ""}`.split("\n").filter((l) => l.trim()).slice(-12);
    console.log(`  ${cmd}\n${out.map((l) => `  ${l}`).join("\n")}`);
  }
}

console.log(failed === 0 ? "\n✓ gate green" : `\n✗ ${failed} step(s) failed`);
process.exit(failed === 0 ? 0 : 1);