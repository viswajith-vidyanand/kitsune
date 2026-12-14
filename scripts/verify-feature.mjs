#!/usr/bin/env node
/** Report a feature's state and how to verify it — `pnpm verify-feature F=F08`. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const id = process.argv.find((a) => a.startsWith("F="))?.slice(2) ?? process.argv[2];
const list = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "feature_list.json"), "utf8"));
const f = list.features.find((x) => x.id === id);
if (!f) {
  console.error(`unknown feature: ${id ?? "(none given)"} — ids: ${list.features.map((x) => x.id).join(", ")}`);
  process.exit(1);
}
console.log(`${f.id}: ${f.state}`);
console.log(`behavior: ${f.behavior}`);
console.log(`verify:   ${f.verification}`);
console.log(`evidence: ${f.evidence}`);