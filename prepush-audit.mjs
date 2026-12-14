/** one-shot: pre-push audit — what's tracked, what's big, what looks like a secret */
import { execSync } from "node:child_process";
import { statSync } from "node:fs";

const files = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean);

const big = files
  .map((f) => {
    try {
      return { f, mb: statSync(f).size / 1024 / 1024 };
    } catch {
      return { f, mb: 0 };
    }
  })
  .sort((a, b) => b.mb - a.mb)
  .slice(0, 12);
console.log("largest tracked files:");
for (const b of big) console.log(`  ${b.mb.toFixed(2).padStart(8)} MB  ${b.f}`);

const total = files
  .map((f) => {
    try {
      return statSync(f).size;
    } catch {
      return 0;
    }
  })
  .reduce((a, b) => a + b, 0);
console.log(`\ntracked files: ${files.length}, total ${((total / 1024 / 1024) | 0)} MB`);

// paths that must NEVER be tracked
const forbidden = [/node_modules/, /\/target\//, /^apps\/desktop\/binaries\//, /^apps\/desktop\/src-tauri\/resources\//, /\.learnsmith/, /\/\.kitsune\//, /\/dist\//, /\.env$/];
const leaked = files.filter((f) => forbidden.some((re) => re.test(f)));
console.log(leaked.length ? `LEAKED PATHS:\n  ${leaked.join("\n  ")}` : "no build/tool/state paths tracked ✓");

// secret-shaped lines in tracked text
const secretish = [];
for (const f of files) {
  if (!/\.(ts|tsx|js|mjs|json|md|sql|rs|toml|ya?ml|html|css)$/.test(f)) continue;
  try {
    const c = statSync(f).size > 2_000_000 ? "" : require("node:fs").readFileSync(f, "utf8");
    const lines = c.split("\n");
    lines.forEach((l, i) => {
      if (/(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/.test(l)) {
        secretish.push(`${f}:${i + 1}`);
      }
    });
  } catch {}
}
console.log(secretish.length ? `SECRET-SHAPED LINES:\n  ${secretish.join("\n  ")}` : "no secret-shaped strings ✓");