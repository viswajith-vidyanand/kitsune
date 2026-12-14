#!/usr/bin/env node
/**
 * Kitsune packaging — bundle the engine for the installed app.
 *
 * The installed app can't run `tsx watch src/index.ts`, so this script:
 *   1. esbuild-bundles the engine to ONE CJS file (pure-JS deps inlined;
 *      better-sqlite3 stays external — it's a native addon)
 *   2. copies better-sqlite3 (with its prebuilt .node) next to it
 *   3. copies the skills/ folder and a Node runtime into Tauri resources
 *
 * Output lands in apps/desktop/src-tauri/resources/, which tauri.conf.json
 * ships inside the installer. Run before `tauri build`:
 *   node scripts/bundle-engine.mjs
 */
import { build } from "esbuild";
import { mkdir, cp, rm, stat, realpath, access, readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = path.join(ROOT, "apps", "engine");
const RES = path.join(ROOT, "apps", "desktop", "src-tauri", "resources");
const OUT_ENGINE = path.join(RES, "engine");

const size = async (p) => (await stat(p)).size;
const mb = (b) => `${(b / 1024 ** 2).toFixed(1)} MB`;
async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/* 1 — the engine bundle */
await rm(OUT_ENGINE, { recursive: true, force: true });
await mkdir(OUT_ENGINE, { recursive: true });

// @openmaic/generation resolves its Markdown prompt dirs from import.meta.url,
// which esbuild empties in CJS. Rewrite those two constants to an env path
// (KITSUNE_OPENMAIC_PROMPTS_DIR) and ship the package's prompts/ folders.
const openmaicPromptsPlugin = {
  name: "openmaic-prompts-dir",
  setup(api) {
    api.onLoad({ filter: /@openmaic[\/\\]generation[\/\\]dist[\/\\].*loader\.js$/ }, async (args) => {
      let src = await readFile(args.path, "utf8");
      const before = src;
      src = src.replace(
        /const (DEFAULT_PROMPTS_DIR|PROMPTS_DIR) = resolve\(dirname\(fileURLToPath\(import\.meta\.url\)\), [^;]+\);/,
        (m, name) =>
          `const ${name} = process.env.KITSUNE_OPENMAIC_PROMPTS_DIR ?? process.cwd();`
      );
      if (src === before) throw new Error(`prompts-dir rewrite found no match in ${args.path}`);
      return { contents: src, loader: "js" };
    });
  }
};

await build({
  entryPoints: [path.join(ENGINE, "src", "index.ts")],
  outfile: path.join(OUT_ENGINE, "engine.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  // better-sqlite3 is a native addon — must stay external and ship beside it.
  // The three cloud SDKs are optional provider clients inside @open-multi-agent/core;
  // Kitsune runs local-only (llama.cpp), so they alias to a throwing stub.
  external: ["better-sqlite3"],
  alias: {
    "@anthropic-ai/sdk": path.join(ROOT, "scripts", "stubs", "empty.cjs"),
    "@aws-sdk/client-bedrock-runtime": path.join(ROOT, "scripts", "stubs", "empty.cjs"),
    "@google/genai": path.join(ROOT, "scripts", "stubs", "empty.cjs")
  },
  sourcemap: false,
  minify: false,
  logLevel: "info",
  plugins: [openmaicPromptsPlugin],
  define: { "process.env.NODE_ENV": '"production"' }
});
console.log("  ✓ engine.cjs bundled");

/* 2 — better-sqlite3 with its prebuilt native addon (resolve pnpm symlinks) */
const bsql = path.join(ENGINE, "node_modules", "better-sqlite3");
const bsqlReal = await realpath(bsql);
const nm = path.join(OUT_ENGINE, "node_modules", "better-sqlite3");
await mkdir(path.dirname(nm), { recursive: true });
// only what runtime needs: lib/ + the win prebuilds + metadata (no src/deps/binding.gyp)
for (const entry of ["lib", "prebuilds", "package.json", "LICENSE", "README.md"]) {
  await cp(path.join(bsqlReal, entry), path.join(nm, entry), { recursive: true });
}
const prebuilds = path.join(nm, "prebuilds");
for (const entry of await readdir(prebuilds)) {
  if (entry !== "win32-x64.node" && entry !== "win32-arm64.node") {
    await rm(path.join(prebuilds, entry), { force: true });
  }
}
const addon = path.join(prebuilds, "win32-x64.node");
if (!(await exists(addon))) throw new Error("win32-x64 prebuild missing — run pnpm install first");
console.log("  ✓ better-sqlite3 + native addon copied");

/* 3 — skills (the teacher reads them at plan time) */
await rm(path.join(RES, "skills"), { recursive: true, force: true });
await cp(path.join(ROOT, "skills"), path.join(RES, "skills"), { recursive: true });
console.log("  ✓ skills/ shipped");

/* 3b — the SQL migrations (single-sourced with the Rust core) */
const migrations = path.join(ROOT, "apps", "desktop", "src-tauri", "migrations");
await rm(path.join(RES, "migrations"), { recursive: true, force: true });
await cp(migrations, path.join(RES, "migrations"), { recursive: true });
console.log("  ✓ migrations/ shipped");

/* 3c — @openmaic/generation's Markdown prompt dirs (rewritten to env path).
   The package root IS the prompts dir (templates/ + snippets/), plus prompts-pbl/. */
const genRoot = await realpath(path.join(ENGINE, "node_modules", "@openmaic", "generation"));
const promptsOut = path.join(RES, "openmaic-prompts");
await rm(promptsOut, { recursive: true, force: true });
await mkdir(promptsOut, { recursive: true });
for (const dir of ["templates", "snippets", "prompts-pbl"]) {
  if (await exists(path.join(genRoot, dir))) {
    await cp(path.join(genRoot, dir), path.join(promptsOut, dir), { recursive: true });
  }
}
if (!(await exists(path.join(promptsOut, "templates")))) throw new Error("openmaic templates/ missing");
console.log("  ✓ openmaic prompts/ shipped (templates + snippets + prompts-pbl)");

/* 3d — llama-server + its DLLs (the CUDA/ggml runtime it needs beside it) */
const toolsSrc = path.join(ROOT, "apps", "desktop", "binaries", "tools");
const toolsOut = path.join(RES, "tools");
await rm(toolsOut, { recursive: true, force: true });
await mkdir(toolsOut, { recursive: true });
const llamaExe = path.join(toolsSrc, "llama-server.exe");
if (!(await exists(llamaExe))) throw new Error("llama-server.exe not found — run scripts/fetch-sidecars.mjs --tool llama-cpp");
await cp(llamaExe, path.join(toolsOut, "llama-server.exe"));
let dlls = 0;
for (const entry of await readdir(toolsSrc)) {
  if (entry.endsWith(".dll") && !entry.includes("cuda-impl")) {
    await cp(path.join(toolsSrc, entry), path.join(toolsOut, entry));
    dlls++;
  }
}
const llamaSizes = await Promise.all([llamaExe].map(size));
console.log(`  ✓ tools/: llama-server.exe + ${dlls} DLLs (${mb(llamaSizes[0])} + runtime)`);

/* 4 — a Node runtime (same major version the engine develops against) */
const nodeSrc = execFileSync("node", ["-p", "process.execPath"], { encoding: "utf8" }).trim();
const nodeOut = path.join(RES, "node", "node.exe");
await mkdir(path.dirname(nodeOut), { recursive: true });
await cp(nodeSrc, nodeOut);
console.log(`  ✓ node runtime copied from ${nodeSrc}`);

/* 5 — regenerate tauri.conf.json's resources map from the ACTUAL tree.
   Per Tauri's ResourcePaths semantics the map keys must be DIRECTORIES (they
   get walked and their structure preserved under the dest) — file keys would
   collapse to the dest dir itself and collide (build fails with os error 5). */
const confPath = path.join(ROOT, "apps", "desktop", "src-tauri", "tauri.conf.json");
const conf = JSON.parse(await readFile(confPath, "utf8"));
const resources = {};
for (const entry of await readdir(RES, { withFileTypes: true })) {
  if (entry.isDirectory()) resources[`resources/${entry.name}`] = `${entry.name}/`;
  else throw new Error(`unexpected root-level resource file: ${entry.name} — resources must be directories`);
}
if (Object.keys(resources).length === 0) throw new Error("no resources found to ship");
conf.bundle.resources = resources;
await writeFile(confPath, `${JSON.stringify(conf, null, 2)}\n`, "utf8");
console.log(`  ✓ tauri.conf.json resources map regenerated (${Object.keys(resources).length} dirs, structure preserved)`);

const kb = (b) => `${(b / 1024).toFixed(0)} KB`;
console.log(`\nresources ready:`);
console.log(`  engine/engine.cjs        ${kb(await size(path.join(OUT_ENGINE, "engine.cjs")))}`);
console.log(`  engine/node_modules/     better-sqlite3 + addon`);
console.log(`  skills/                  teaching skills`);
console.log(`  node/node.exe            ${kb(await size(nodeOut))}`);