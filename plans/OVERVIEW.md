# LearnSmith — One-Page Overview

**One sentence:** A local-first desktop app that turns *your* files — PDFs, PowerPoints, YouTube
links, web pages — into studyable interactive lessons using multi-agent AI running entirely on
your machine, and tells you honestly how long it will take before it starts.

**The promise:** zero API cost, fully offline, your data never leaves the machine.

## User journey
1. **Drop material** — KTU exam PDFs, a PPTX lecture, a YouTube link, a folder of notes, a web URL.
2. **See the cost** — the app reads your hardware + measured tok/s and shows "≈ 35–50 min" *before* you commit.
3. **Agents build the lesson** — an orchestrator (routing decisions graded by Kev-0.8B, calibrated) drives researcher → analyst → outline-planner → scene-writer → quiz-writer agents on your local model, using OpenMAIC's proven generation engine, shaped by editable markdown **skills**.
4. **Study** — fullscreen player: slides, quizzes (deterministic grading first, Kev semantic grading below-confidence flagged "review yourself"), interactive scenes; progress is tracked.
5. **Ask** (M2) — tutor chat grounded in your own documents with citations.

## What it is NOT
Not browser-based (it's a Tauri `.exe`) · not an OpenMAIC fork (it *uses* OpenMAIC's published packages as libraries) · not cloud-dependent (every capability has a local fallback) · not pretending: the app shows real measured performance, including when your hardware is the limit.

## Architecture (one picture)
```
┌── React 19 UI (Tauri webview) ────────── owner-built, animation-rich (plans/ui-spec.md)
│   renders lessons via @openmaic/renderer + bespoke QuizScene
├── Rust core: window · rusqlite (SQLite) · spawns sidecars · system info
├── Node engine sidecar ────────────────── the brain (owns generation)
│   agents: @open-multi-agent/core (bounded loops, crash-resume, JSON enforcement)
│   skills: skills/*.md loader (user-editable)
│   pipeline: @openmaic/generation → DSL outline → scenes → lesson
│   ingest: unpdf · @openmaic/importer · yt-dlp+ffmpeg+whisper.cpp · readability→Scrapling
├── Model: llama.cpp llama-server (chat, pinned flags) · Ollama /api/embed (embeddings)
├── Kev-0.8B sidecar (calibrated quiz grading + routing) ─ optional, fallbacks exist
├── SearXNG sidecar (opt-in web search) · Marker-fast / RapidOCR (quality paths, opt-in)
└── Storage: one SQLite file (documents, lessons, progress, jobs, vectors via sqlite-vec)
```

## Honest limits (designed around, not hidden)
- Your machine: 8B@16K split ≈ 25–32 tok/s (default) · 8B full-GPU ≈ 45–55 · 14B ≈ 7–11 · 32B needs 32GB RAM · **70B unreachable on 15.4GB by any strategy**. The ETA screen states this.
- LaTeX-compiled exam PDFs need the Marker quality sidecar (~150–400 MB, opt-in) for equations/tables.
- Install ≈ 580 MB (whisper models) + optional Python extras; compact fallbacks documented.
- v1 ships unsigned (SmartScreen warning) — signing deferred.

## Division of labor
- **Owner:** all UI craft — components, motion, illustration — against `plans/ui-spec.md` tokens + contracts.
- **Harness (this project):** scaffold, engine, sidecars, storage, ETA, packaging, integration.

## Build sequence (blueprint, 13 steps, one commit each)
`0 scaffold → 1 toolchain → 2 model client → 3 SQLite → 4 ingestion → 5 agents+skills → 6 outline →
7 scenes+quiz-grading → 8 UI integration (owner screens) → 9 ETA screen → 10 web research →
11 tutor chat (M2) → 12 export+packaging`. M1 = steps 0–8 (+9); M2 = 10–11.