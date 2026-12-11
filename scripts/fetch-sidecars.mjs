#!/usr/bin/env node
/**
 * Kitsune Step 1 â€” toolchain bring-up (fetcher).
 *
 * Downloads every external tool Kitsune shells out to, into
 * apps/desktop/binaries/ (gitignored). Idempotent: re-running skips completed
 * downloads. Nothing runs at install time; you run this script yourself.
 *
 * Usage:
 *   node scripts/fetch-sidecars.mjs --list            # show tools + sizes
 *   node scripts/fetch-sidecars.mjs --tool llama-cpp   # one tool
 *   node scripts/fetch-sidecars.mjs --tool yt-dlp,ffmpeg
 *   node scripts/fetch-sidecars.mjs --all              # everything (â‰ˆ5.5 GB)
 *   node scripts/fetch-sidecars.mjs --all --dry-run
 *
 * Pins live in TOOLS below. If a download breaks upstream, bump the pin here â€”
 * the README documents which version is known-good on this machine.
 */
import { createWriteStream } from "node:fs";
import { mkdir, stat, rm, rename, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "apps", "desktop", "binaries");
const TOOLS_DIR = path.join(BIN, "tools");

const GB = 1024 ** 3;

const TOOLS = {
  "llama-cpp": {
    desc: "llama.cpp llama-server â€” nightly CUDA 12.4 build (+ its CUDA-DLL archive)",
    size: 0.73 * GB,
    async run() {
      // Stable tags ship no binaries; CUDA builds live on nightly tags (bXXXXX).
      // Each nightly splits: binaries zip + a matching cudart (CUDA DLLs) zip.
      const releases = await getJson(
        "https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=10"
      );
      const binPat = /^llama-b\d+-bin-win-cuda-12\.4-x64\.zip$/;
      const rel = releases.find((r) => r.assets.some((a) => binPat.test(a.name)));
      if (!rel) throw new Error("no recent nightly carries the win-cuda-12.4 build");
      const bins = rel.assets.filter((a) => binPat.test(a.name) || /^cudart-llama-bin-win-cuda-12\.4-x64\.zip$/.test(a.name));
      log(`nightly ${rel.tag_name}: ${bins.map((a) => a.name).join(" + ")}`);
      for (const asset of bins) {
        const dest = path.join(TOOLS_DIR, asset.name);
        if (!(await exists(dest))) await download(asset.browser_download_url, dest);
        else log(`  (cached) ${asset.name}`);
        await unzip(dest, TOOLS_DIR);
      }
      await writeFile(path.join(TOOLS_DIR, "llama-cpp.pin.txt"), `${rel.tag_name}\n`, "utf8");
      log(`pinned: ${rel.tag_name}`);
    },
    verify() { return has(["tools/llama-server.exe"]) || has(["tools/llama-server/llama-server.exe"]); }
  },

  whisper: {
    desc: "whisper.cpp built from source (CPU build; --cuda needs CUDA toolkit)",
    size: 0.05 * GB,
    async run() {
      const src = path.join(TOOLS_DIR, "whisper.cpp-src");
      if (!(await exists(src))) {
        run("git", ["clone", "--depth", "1", "https://github.com/ggml-org/whisper.cpp.git", src]);
      } else {
        run("git", ["-C", src, "pull"]);
      }
      // CMake configure + build (binaries land in src/build/bin)
      const buildDir = path.join(src, "build");
      await mkdir(buildDir, { recursive: true });
      run("cmake", ["-S", src, "-B", buildDir, "-DCMAKE_BUILD_TYPE=Release"], { silent: false });
      run("cmake", ["--build", buildDir, "--config", "Release", "-j"]);
    },
    verify() { return has(["tools/whisper.cpp-src/build/bin/Release/whisper-cli.exe", "tools/whisper.cpp-src/build/bin/whisper-cli.exe"]); }
  },

  "whisper-models": {
    desc: "Whisper models: large-v3-turbo-q5_0 (EN) + medium-q5_0 (ML/HI) + Silero VAD",
    size: 1.0 * GB,
    async run() {
      const base = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main";
      for (const f of [
        "ggml-large-v3-turbo-q5_0.bin",
        "ggml-medium-q5_0.bin",
        "ggml-silero-v6.2.0.bin"
      ]) {
        await download(`${base}/${f}`, path.join(TOOLS_DIR, "models", f));
      }
    },
    verify() { return has(["tools/models/ggml-large-v3-turbo-q5_0.bin", "tools/models/ggml-medium-q5_0.bin", "tools/models/ggml-silero-v6.2.0.bin"]); }
  },

  "yt-dlp": {
    desc: "yt-dlp (YouTube metadata + audio) â€” pinned via GitHub latest",
    size: 0.02 * GB,
    async run() {
      const out = path.join(TOOLS_DIR, "yt-dlp.exe");
      await download("https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe", out);
    },
    verify() { return has(["tools/yt-dlp.exe"]); }
  },

  ffmpeg: {
    desc: "ffmpeg â€” LGPL build (D9: GPL build is NOT shipped)",
    size: 0.08 * GB,
    async run() {
      const zip = path.join(TOOLS_DIR, "ffmpeg-lgpl-win64.zip");
      await download(
        "https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-lgpl.zip",
        zip
      );
      await unzip(zip, path.join(TOOLS_DIR, "ffmpeg"));
    },
    verify() { return has(["tools/ffmpeg/bin/ffmpeg.exe"]) || has(["tools/ffmpeg/ffmpeg-master-latest-win64-lgpl/bin/ffmpeg.exe"]); }
  },

  ollama: {
    desc: "Ollama (embeddings ONLY â€” chat runs on llama.cpp; research Â§3')",
    size: 0.0,
    async run() {
      log("Ollama installs via winget:  winget install Ollama.Ollama");
      log("then pull embeddings + chat-fallback models:");
      log("  ollama pull embeddinggemma-2:270m      # embeddings (Step 3/11)");
      log("  ollama pull qwen3:8b                   # chat fallback / quick checks");
      log("  ollama pull nomic-embed-text           # M2 lightweight fallback");
      log("set OLLAMA_CONTEXT_LENGTH=16384 in your environment (prevents 4K truncation)");
    },
    async verify() { return has(["tools/.ollama-installed.flag"]) || (await exists(path.join(process.env.LOCALAPPDATA ?? "", "Programs", "Ollama", "ollama.exe"))); }
  },

  kev: {
    desc: "Kev-0.8B (calibrated quiz grading + routing) â€” uv venv, NOT pip (name collision)",
    size: 1.6 * GB,
    async run() {
      const dir = path.join(TOOLS_DIR, "kev");
      if (!(await exists(dir))) {
        run("git", ["clone", "--depth", "1", "https://github.com/jaredpalmer/kev.git", dir]);
      }
      run("uv", ["sync", "--extra", "serve"], { cwd: dir, silent: false });
      log("serve later with:  uv run --extra serve python -m kev.serve --run jaredpalmer/kev-0.8b --port 8009");
    },
    verify() { return has(["tools/kev/pyproject.toml"]); }
  },

  scrapling: {
    desc: "Scrapling (tier-2 web fetch) â€” project venv at tools/venv",
    size: 0.6 * GB,
    async run() {
      run("py", ["-3.12", "-m", "venv", path.join(TOOLS_DIR, "venv")], { silent: false });
      const py = path.join(TOOLS_DIR, "venv", "Scripts", "python.exe");
      run(py, ["-m", "pip", "install", "-U", "pip"], { silent: false });
      run(py, ["-m", "pip", "install", "scrapling[fetchers]"], { silent: false });
      log("browser engine (optional, +~150 MB):  " + py + " -m scrapling.cli install");
    },
    verify() { return has(["tools/venv/Scripts/python.exe"]); }
  },

  "chat-model": {
    desc: "qwen3:8b Q4_K_M GGUF (the chat model llama-server serves) â€” official Qwen quant",
    size: 5.03 * GB,
    async run() {
      await download(
        "https://huggingface.co/Qwen/Qwen3-8B-GGUF/resolve/main/Qwen3-8B-Q4_K_M.gguf",
        path.join(TOOLS_DIR, "models", "qwen3-8b-q4_k_m.gguf")
      );
    },
    verify() { return has(["tools/models/qwen3-8b-q4_k_m.gguf"]); }
  },

  "exo-check": {
    desc: "D16c: re-verify the multi-device cluster option (llama.cpp --rpc alternative)",
    size: 0,
    async run() {
      try {
        const r = await getJson("https://api.github.com/repos/exo-explore/exo");
        log(`exo exists: ${r.full_name} ${r.stargazers_count}â˜… ${r.license?.spdx_id ?? "no license"} pushed ${r.pushed_at}`);
        log("Cluster mode remains OPTIONAL â€” zero Windows nodes reported upstream.");
      } catch {
        log("exo API check failed â€” cluster mode stays OFF; llama.cpp --rpc (custom build) is the fallback.");
      }
    },
    verify() { return false; } // sync false: re-check every run by design
  }
};

// â”€â”€â”€ helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function has(relPaths) {
  return relPaths.some((p) => existsSync(path.join(BIN, p)));
}
function existsSync(p) { try { statSync(p); return true; } catch { return false; } }
async function exists(p) { return existsSync(p); }
function mb(b) { return `${(b / 1024 ** 2).toFixed(1)} MB`; }
function log(msg) { console.log(`  ${msg}`); }
function run(cmd, args, opts = {}) {
  execFileSync(cmd, args, { stdio: opts.silent === false ? "inherit" : "pipe", cwd: opts.cwd ?? ROOT });
}
async function getJson(url) {
  const res = await fetch(url, { headers: { "user-agent": "kitsune-fetch-sidecars" } });
  if (!res.ok) throw new Error(`${url} â†’ HTTP ${res.status}`);
  return res.json();
}
async function download(url, dest) {
  await mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  const res = await fetch(url, { redirect: "follow", headers: { "user-agent": "kitsune-fetch-sidecars" } });
  if (!res.ok) throw new Error(`download ${url} â†’ HTTP ${res.status}`);
  await pipeline(res.body, createWriteStream(tmp));
  await rename(tmp, dest);
  log(`âœ“ ${path.relative(BIN, dest)} (${mb((await stat(dest)).size)})`);
}
async function unzip(zip, dest) {
  const ps = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${zip}','${dest}')`;
  const tmp = `${dest}.__extract`;
  await rm(tmp, { recursive: true, force: true });
  const psTmp = ps.replace(`'${dest}')`, `'${tmp}')`);
  execFileSync("powershell", ["-NoProfile", "-Command", psTmp], { stdio: "pipe" });
  // merge entries with overwrite (ExtractToDirectory cannot overwrite)
  const { readdir, rename } = await import("node:fs/promises");
  for (const entry of await readdir(tmp, { withFileTypes: true })) {
    const from = path.join(tmp, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await mkdir(to, { recursive: true });
      for (const f of await readdir(from)) await rename(path.join(from, f), path.join(to, f));
    } else {
      await rm(to, { force: true });
      await rename(from, to);
    }
  }
  await rm(tmp, { recursive: true, force: true });
  log(`âœ“ unzipped ${path.basename(zip)} (merged)`);
}

// â”€â”€â”€ main â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const args = process.argv.slice(2);
const list = args.includes("--list");
const dry = args.includes("--dry-run");
const all = args.includes("--all");
const toolArg = args.find((a) => a.startsWith("--tool")) && args[args.indexOf("--tool") + 1];
const tools = all ? Object.keys(TOOLS) : (toolArg ?? "").split(",").filter(Boolean);

if (list || tools.length === 0) {
  console.log("\nKitsune sidecar bring-up â€” tools:\n");
  for (const [id, t] of Object.entries(TOOLS)) {
    const done = t.verify?.() ? " âœ“ installed" : "";
    console.log(`  ${id.padEnd(16)} ${(t.size ? `${(t.size / GB).toFixed(2)} GB` : "manual").padEnd(10)} ${t.desc}${done}`);
  }
  console.log("\nusage: node scripts/fetch-sidecars.mjs --tool llama-cpp,whisper\n");
  process.exit(0);
}

let failures = 0;
for (const id of tools) {
  const tool = TOOLS[id];
  if (!tool) { console.error(`unknown tool: ${id}`); failures++; continue; }
  if (tool.verify?.()) { console.log(`\n[${id}] already installed â€” skipping`); continue; }
  console.log(`\n[${id}] ${tool.desc}`);
  if (dry) { console.log(`  (dry-run) would download ~${(tool.size / GB).toFixed(2)} GB`); continue; }
  try {
    await mkdir(TOOLS_DIR, { recursive: true });
    await tool.run();
    const ok = tool.verify?.();
    if (ok === true) log("  âœ“ verified");
    else log("  âš  ran, but not self-verifiable here â€” verify per setup-tools.md Â§5");
  } catch (err) {
    console.error(`  âœ— ${id}: ${err.message}`);
    failures++;
  }
}
console.log(failures ? `\n${failures} tool(s) failed` : "\nall tools ready");
process.exit(failures ? 1 : 0);