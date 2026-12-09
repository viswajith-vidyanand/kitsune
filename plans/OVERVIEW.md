# LearnSmith — One-Page Overview

**One sentence:** A local-first desktop app that is a **virtual classroom**: you give it your
materials (or let it find them), a team of local AI agents builds the course on your machine while
an animated **2D teacher sprite** teaches you topic-by-topic in phases — slides, interactive
segments, live questions, and embedded YouTube lessons — and it tells you honestly how long
everything will take before it starts.

**The promise:** your files, your model, zero API cost, no cloud — and you never sit staring at a
progress bar while the first lesson cooks.

## The app in phases

- **Phase 0 — One-time setup:** the teacher sprite opens with a scripted intro (what the app is, what it can do — no model needed yet), you **pick your room** (theme), then guided setup where the teacher narrates every step and **every option explains itself on hover** (tooltip + the teacher's in-character line). Hardware detected, model + tools configured (llama.cpp, embeddings, whisper, Kev), ETA calibration runs as the "test the engine" finale, then playable micro-demos of what's possible.
- **Phase 1 — Create a classroom:** name, level/depth, teaching style (editable skills). Sources: drop your PDFs/PPTX/notes/photos **or** tell it a topic and it researches (web + YouTube) itself.
- **Phase 2 — The plan:** agents propose a module-by-module outline (you can tweak) with a per-module + total ETA computed from *your measured* tok/s.
- **Phase 3 — Class begins fast:** only Module 1 is built first (a handful of scenes); the rest generate **in the background while you're already learning**. The teacher sprite opens the class. The wait — minutes, not hours — is spent inside the guided tour, not a blank screen.
- **Phase 4 — The teaching loop, module by module:** visual slides → interactive segment → **live question** (sprite reacts to your answer: celebrates, encourages, explains) → embedded YouTube clip when video teaches it better → check for understanding → next module. "Next module: being prepared…" states are designed, not failures.
- **Phase 5 — Wrap-up:** recap, weak-spot review from your quiz results, progress saved; tutor chat with citations follows (M2).

## What it is NOT
Not browser-based (a Tauri `.exe`) · not an OpenMAIC fork (it *uses* OpenMAIC's published packages as libraries) · not cloud-dependent (every capability has a local fallback) · not a slide deck — a phased classroom with a teacher in it.

## Architecture (one picture)
```
┌── React 19 UI (Tauri webview) ────────── owner-built, animation-rich (plans/ui-spec.md)
│   TeacherSprite (state machine) · QuizScene · VideoScene · Player · Setup wizard
├── Rust core: window · rusqlite (SQLite) · spawns sidecars · system info
├── Node engine sidecar ────────────────── the brain
│   agents: OMA (bounded loops, crash-resume, JSON enforcement) + skills/*.md
│   pipeline: @openmaic/generation → DSL outline → per-module scene builds
│   queue: module-1 first, rest in background, prefetch next when current starts
│   teacher events: speech / whiteboard / effect / quiz-verdict → UI sprite hooks
│   ingest: unpdf · @openmaic/importer · yt-dlp+ffmpeg+whisper.cpp (clip-aligned) · readability→Scrapling
├── Model: llama.cpp llama-server (chat, pinned flags) · Ollama /api/embed · Kev-0.8B (grading/routing)
├── Opt-in sidecars: SearXNG (research) · Marker-fast/RapidOCR (PDF quality) · Kokoro (TTS, later)
└── Storage: one SQLite file (documents, outlines, lessons, modules, progress, jobs, vectors)
```

## Honest limits (designed around, shown in-app)
- Your machine: 8B@16K split ≈ 25–32 tok/s · 8B full-GPU ≈ 45–55 · 14B ≈ 7–11 · 32B needs 32GB RAM · **70B unreachable on 15.4GB by any strategy**. Class speed = these numbers, so Module 1 is deliberately small (3–6 scenes, ≈ 5–15 min worst case) and the wait is productive.
- LaTeX-compiled exam PDFs need the Marker opt-in for equations/tables; scanned pages → RapidOCR opt-in.
- Install ≈ 580 MB (whisper models) + optional Python extras; compact fallbacks documented. v1 unsigned.

## Division of labor
- **Owner:** all UI craft — TeacherSprite art + state machine, screens, motion, illustration — against `plans/ui-spec.md` tokens + contracts.
- **Harness:** engine, agents, staggered generation, ingestion, ETA, packaging, plumbing.

## Build sequence (blueprint, 13 steps)
`0 scaffold+setup wizard → 1 toolchain → 2 model client → 3 SQLite → 4 ingestion(+YouTube clips) →
5 agents+skills+staggered queue+teacher events → 6 outline (modules) → 7 per-module scenes+video+grading →
8 UI integration (phases, sprite, player) → 9 ETA screen → 10 web research → 11 tutor chat (M2) →
12 export+packaging`. M1 = 0–9; M2 = 10–11.