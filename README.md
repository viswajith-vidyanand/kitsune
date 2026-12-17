<div align="center">

<img src="docs/screens/library.png" alt="Kitsune" width="860">

# Kitsune

### A classroom that runs entirely on your machine.

Drop in a PDF, a lecture, or a YouTube link — an animated fox teacher builds a
lesson from it and teaches you. **Offline. Free. No account, no key, no cloud.**

<p>
<img src="https://img.shields.io/badge/100%25_local-6b8f71?style=flat-square" alt="local-first">
<img src="https://img.shields.io/badge/zero_API_cost-c46a4a?style=flat-square" alt="zero cost">
<img src="https://img.shields.io/badge/Tauri_v2_·_React_19-5b7a9d?style=flat-square" alt="stack">
<img src="https://img.shields.io/badge/license-MIT-7a6aa8?style=flat-square" alt="MIT">
</p>

</div>

---

Every AI study tool asks you to upload your notes to someone else's server.
**Kitsune doesn't.** It runs a local model on your own GPU, reads your own
files, and teaches from them. What you study never leaves the machine — and the
cost is a one-time model download instead of a monthly bill.

It also measures before it promises: it probes your machine's real tokens/sec
and prices every lesson from that number *before* building it.

```
This machine, just measured:  qwen3-8b-q4_k_m · 43.5 tok/s
A 15-scene lesson:            ≈ 11 minutes
```

## What it does

- **📚 Classrooms from your material** — PDFs, slides, notes, YouTube links, web pages. Module 1 builds first so class begins in minutes; the rest follow in the background.
- **🎒 A demo session, built in** — a fresh install opens on a real classroom so you can see what a lesson feels like before building your own. Delete it whenever.
- **🦊 A teacher that notices you** — every answer captures *why* you thought that, so a wrong answer repairs the exact spot that broke instead of re-explaining everything.
- **🧠 Spaced recall** — cards seeded from the questions you were already asked, scheduled by a deterministic SM-2 engine. No model call to remember you.
- **🕸️ A knowledge map, drawn** — every scene you've answered, with amber nodes where understanding still needs repair.
- **💬 A tutor that shows its work** — answers grounded in *your* material, with the source chunk cited and inspectable.
- **🔌 Any provider** — runs offline by default; add any OpenAI-compatible endpoint in Settings if you'd rather.

<div align="center">
<table>
<tr>
<td><img src="docs/screens/player.png" width="400" alt="The player"></td>
<td><img src="docs/screens/knowledge.png" width="400" alt="Knowledge map"></td>
</tr>
<tr>
<td><img src="docs/screens/review.png" width="400" alt="Review"></td>
<td><img src="docs/screens/tutor.png" width="400" alt="Tutor chat"></td>
</tr>
</table>
</div>

## Install

**Windows x64** — grab the installer from [Releases](../../releases).

> No release published yet — the first one is being cut. Until then, build from
> source below (about ten minutes). The installer is unsigned by choice; there is
> no telemetry in the binary.

Needs 12 GB RAM, 6 GB VRAM for a good experience, ~6 GB disk.

## Build from source

Needs **Node ≥ 22.19**, **pnpm 12.x**, and **Rust stable + MSVC build tools**.

```bash
git clone https://github.com/viswajith-vidyanand/kitsune.git && cd kitsune
pnpm install

# the tools + the local model
node scripts/fetch-sidecars.mjs --tool llama-cpp,chat-model,yt-dlp,ffmpeg

# prove it's green, then run it
pnpm check
pnpm --filter @kitsune/engine start:once        # engine on :8781
node apps/desktop/binaries/tools/llama-server.exe \
  -m apps/desktop/binaries/tools/models/qwen3-8b-q4_k_m.gguf \
  -c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0 \
  --host 127.0.0.1 --port 8080
pnpm --filter desktop tauri dev
```

`pnpm check` is the gate — 83 engine tests, 9 Rust tests, typechecks on both sides, and a production web build.

## Stack

Tauri v2 (Rust) window + SQLite · React 19 webview · Node engine sidecar ·
llama.cpp serving Qwen3-8B Q4_K_M · one SQLite file shared by both runtimes.

## License

[MIT](LICENSE) — fork it, ship it, sell it, learn from it.

<div align="center"><sub>Built by one person who wanted to study offline and couldn't.</sub></div>