<div align="center">

<img src="docs/screens/library.jpg" alt="Kitsune — a local-first AI classroom" width="880">

# Kitsune

### A classroom that lives on your machine.

**Drop in a PDF, a lecture, or a YouTube link. An animated fox teacher builds a
lesson from it — slides, video segments, questions that check you after every
step — and everything runs offline, for free, with no account.**

No cloud. No API key. No subscription. No "your free tier ended".

<p>
  <img src="https://img.shields.io/badge/local--first-6b8f71?style=flat-square" alt="local-first">
  <img src="https://img.shields.io/badge/offline-ready-8a6f4d?style=flat-square" alt="offline ready">
  <img src="https://img.shields.io/badge/zero_API_cost-c46a4a?style=flat-square" alt="zero API cost">
  <img src="https://img.shields.io/badge/Tauri_v2-React_19-5b7a9d?style=flat-square" alt="Tauri v2 + React 19">
  <img src="https://img.shields.io/badge/license-MIT-7a6aa8?style=flat-square" alt="MIT license">
</p>

[Download](#-install) · [What it does](#-what-it-does) · [How it works](#-how-it-works) · [Build it](#-build-from-source) · [Roadmap](#-roadmap)

</div>

---

## Why this exists

Every AI study tool asks you to upload your notes to someone else's server and
trust their privacy policy. If your material is an exam paper under NDA, a
medical text, a legal brief, or you simply don't want a company reading your
revision notes — there has been no honest option.

**Kitsune is the honest option.** It is a real desktop app that runs a local
model on your own GPU, reads your own files, and teaches from them. Nothing
leaves the machine. The lesson is built by *your* hardware, so the cost is a
one-time model download instead of a monthly bill.

And it measures, never promises: it probes your machine's real tokens/sec and
prices every lesson from that number before it starts.

```
Example — the app prints this on your machine before it starts teaching:

  This machine, just measured:  qwen3-8b-q4_k_m · 43.5 tok/s
  A 15-scene lesson:            ≈ 11 minutes
```

---

## ✨ What it does

<table>
<tr>
<td width="50%" valign="top">

### 📚 Classrooms from your material
Drop in PDFs, slide decks, notes, a YouTube link, or a web page. The teacher
plans an exam-weighted outline — module by module — and starts building
**Module 1 immediately** while the rest follow in the background. Class begins
in minutes, not after a full build.

</td>
<td width="50%" valign="top">

### 🦊 A teacher that notices you
Not a chatbot: a pixel fox that thinks, points, celebrates, and explains.
Every quiz answer captures **your own words** — *why* you thought that — so a
wrong answer repairs the exact spot that broke instead of re-explaining
everything.

</td>
</tr>
<tr>
<td valign="top">

### 🧠 Spaced recall that needs no model call
Cards are seeded from the questions you were already asked, then scheduled by a
deterministic SM-2 engine: you rate *Again / Hard / Good / Easy*, and the
schedule holds. No token is spent remembering you.

</td>
<td valign="top">

### 🕸️ A knowledge map, drawn
Every classroom, module and scene you've answered — with dashed lines where the
same idea shows up in more than one room, and amber nodes where understanding is
still under repair. Derived live from what you actually answered.

</td>
</tr>
<tr>
<td valign="top">

### 💬 A tutor that shows its work
Ask anything and get the answer **from your own material**, with the source
chunk cited and inspectable — not a fluent guess from model weights.

</td>
<td valign="top">

### 🔌 Any provider, your choice
Runs fully offline by default. If you'd rather use a cloud model, add any
OpenAI-compatible provider (a base URL and a key that stay on your machine) in
Settings. Local-first is a constraint, not a cage.

</td>
</tr>
</table>

---

## 🖼️ The app

<div align="center">

| | |
|---|---|
| <img src="docs/screens/player.jpg" alt="The player" width="400"> | <img src="docs/screens/knowledge.jpg" alt="Knowledge map" width="400"> |
| **The Player** — one step, one check, gated in order | **The Knowledge Map** — what you know, drawn |
| <img src="docs/screens/review.jpg" alt="Review" width="400"> | <img src="docs/screens/tutor.jpg" alt="Tutor chat" width="400"> |
| **Review** — recall first, then look | **Tutor Chat** — grounded answers with citations |
| <img src="docs/screens/settings.jpg" alt="Settings" width="400"> | |
| **Settings** — your hardware, your measured speed, your honest ETA | |

</div>

---

## 🔧 How it works

```
┌────────────────────────────────────────────────────────────────┐
│  Kitsune desktop app  (Tauri v2 · Rust core · React 19)       │
│                                                                │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────────┐   │
│  │ custom       │   │ 16 screens   │   │ SQLite (rusqlite)│   │
│  │ titlebar     │   │ + fox rig    │   │ one DB, shared   │   │
│  └──────────────┘   └──────────────┘   └──────────────────┘   │
│                             │  native sidecar management      │
├─────────────────────────────┼──────────────────────────────────┤
│  Node engine (sidecar)      │                                  │
│  ┌──────────────┐  ┌────────┴─────┐  ┌────────────────────┐   │
│  │ plan ▸ build │  │ ingest       │  │ grade ▸ schedule   │   │
│  │ ▸ tutor      │  │ PDF/PPTX/    │  │ ▸ review ▸ graph  │   │
│  │              │  │ YouTube/web  │  │                    │   │
│  └──────────────┘  └──────────────┘  └────────────────────┘   │
│                             │                                  │
│  ┌──────────────────────────┴──────────────────────────────┐   │
│  │  llama.cpp  ▸  qwen3-8b Q4_K_M   (your GPU, your model) │   │
│  └─────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────┘
        nothing in this picture touches the network
```

**Three runtimes, one database.** The Rust core owns the window and the SQLite
file; the Node engine owns the agents, ingestion and scheduling; the webview
owns the interface. Migrations are single-sourced, so the two can never drift.

**Honest by construction.** ETAs come from a measured probe of your machine, not
a marketing constant. Quiz grading is deterministic and always explains itself.
A scene that fails never discards the finished ones.

**The installed app brings its own brain.** It starts llama-server and the engine
itself — no terminal, no `npm start`, no docs to read first.

### Stack

| | |
|---|---|
| **Shell** | Tauri v2 (Rust) — window, SQLite via rusqlite, sidecar supervisor |
| **UI** | React 19 + TypeScript, Tailwind, hand-ported design tokens |
| **Engine** | Node + TypeScript — agents, ingestion, retrieval, scheduling |
| **Model** | llama.cpp serving Qwen3-8B Q4_K_M (pinned flags, measured on-device) |
| **Storage** | one SQLite file, WAL, forward-only migrations shared by both runtimes |
| **Tests** | 66 engine tests · 5 Rust tests · typechecks on both sides |

---

## 📦 Install

**Windows (x64)** — grab the latest installer from
[Releases](../../releases) and run it.

> **No installer published yet** — the first release is being cut. Until it
> lands, the fully-supported path is [Build from source](#-build-from-source),
> which takes about ten minutes.

> Windows may warn about an "unknown publisher" — the installer is unsigned by
> choice for now. No telemetry is in the binary to be afraid of.

On first run the app asks you to **stage a model**: it tells you exactly which
file it wants and where to put it (a one-line command, no wizard).

### Requirements

| | |
|---|---|
| **OS** | Windows 10/11 x64 (Linux/macOS builds are straightforward, untested) |
| **RAM** | 12 GB minimum · 16 GB recommended |
| **GPU** | NVIDIA with 6 GB+ VRAM for a good experience (CPU works, it's slow) |
| **Disk** | ~6 GB for the model |

---

## 🔨 Build from source

Needs **Node ≥ 22.19**, **pnpm 12.x** (Corepack), and a **Rust stable** toolchain
with the MSVC build tools for Tauri. You don't need CUDA until you fetch the model.

```bash
git clone https://github.com/<you>/kitsune.git && cd kitsune
pnpm install

# 1. bring the tools + model (llama.cpp, the GGUF, yt-dlp, ffmpeg)
node scripts/fetch-sidecars.mjs --tool llama-cpp,chat-model,yt-dlp,ffmpeg

# 2. the one command that proves the repo is green
pnpm check

# 3. run it
pnpm --filter @kitsune/engine start:once   # engine on :8781
node apps/desktop/binaries/tools/llama-server.exe \
  -m apps/desktop/binaries/tools/models/qwen3-8b-q4_k_m.gguf \
  -c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0 \
  --host 127.0.0.1 --port 8080
pnpm --filter desktop tauri dev

# 4. or build the real installer
node scripts/bundle-engine.mjs && pnpm --filter desktop tauri build
```

`pnpm check` is the gate — engine tests + typecheck, web typecheck + build, Rust
tests. It must exit 0 before anything is claimed to work.

---

## 🗺️ Roadmap

**Shipped** — classrooms from your material · staggered module builds · the fox
teacher · sequentially-gated quizzes with reasoning capture · grounded tutor with
citations · spaced recall · the knowledge map · any OpenAI-compatible provider ·
an installer that brings its own model server.

**Next** — a first-run model download (no manual staging) · a learner probe that
finds where understanding ends before teaching · export of a whole classroom ·
dictation and voice.

**Explicitly not planned** — accounts, sync, telemetry, a cloud service.

---

## 🤝 Contributing

This is a hobby project given away freely, and it's built to be forked. If you
want to help: run `pnpm check`, pick anything in the roadmap, and open a PR.
`AGENTS.md` describes how the repo is built (and how the agents that build it
keep it honest); `PROGRESS.md` is the live session state.

## 📄 License

[MIT](LICENSE) — fork it, ship it, sell it, learn from it. The bundled
dependencies' licenses are listed in
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

<div align="center">
<br>
<b>Built by one person who wanted to study offline and couldn't.</b>
<br><br>
<img src="https://img.shields.io/badge/100%25-local-6b8f71?style=flat-square" alt="100 percent local">
</div>