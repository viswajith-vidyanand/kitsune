# Kitsune â€” One-Page Overview

**One sentence:** A local-first desktop app that is a **virtual classroom**: you give it your
materials (or let it find them), a team of local AI agents builds the course on your machine while
an animated **2D teacher sprite** teaches you topic-by-topic in phases â€” slides, interactive
segments, live questions, and embedded YouTube lessons â€” and it tells you honestly how long
everything will take before it starts.

**The promise:** your files, your model, zero API cost, no cloud â€” and you never sit staring at a
progress bar while the first lesson cooks.

## The app in phases

- **Phase 0 â€” One-time setup:** the teacher sprite opens with a scripted intro (what the app is, what it can do â€” no model needed yet), you **pick your room** (theme), then guided setup where the teacher narrates every step and **every option explains itself on hover** (tooltip + the teacher's in-character line). Hardware detected, model + tools configured (llama.cpp, embeddings, whisper, Kev), ETA calibration runs as the "test the engine" finale, then playable micro-demos of what's possible.
- **Phase 1 â€” Create a classroom:** name, level/depth, teaching style (editable skills). Sources: drop your PDFs/PPTX/notes/photos **or** tell it a topic and it researches (web + YouTube) itself.
- **Phase 2 â€” The plan:** agents propose a module-by-module outline (you can tweak) with a per-module + total ETA computed from *your measured* tok/s.
- **Phase 3 â€” Class begins fast:** only Module 1 is built first (a handful of scenes); the rest generate **in the background while you're already learning**. The teacher sprite opens the class. The wait â€” minutes, not hours â€” is spent inside the guided tour, not a blank screen.
- **Phase 4 â€” The teaching loop, module by module:** visual slides â†’ interactive segment â†’ **live question** (sprite reacts to your answer: celebrates, encourages, explains) â†’ embedded YouTube clip when video teaches it better â†’ check for understanding â†’ next module. "Next module: being preparedâ€¦" states are designed, not failures.
- **Phase 5 â€” Wrap-up:** recap, weak-spot review from your quiz results, progress saved; tutor chat with citations follows (M2).

## What it is NOT
Not browser-based (a Tauri `.exe`) Â· not an OpenMAIC fork (it *uses* OpenMAIC's published packages as libraries) Â· not cloud-dependent (every capability has a local fallback) Â· not a slide deck â€” a phased classroom with a teacher in it.

## Architecture (one picture)
```
â”Œâ”€â”€ React 19 UI (Tauri webview) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ owner-built, animation-rich (plans/ui-spec.md)
â”‚   TeacherSprite (state machine) Â· QuizScene Â· VideoScene Â· Player Â· Setup wizard
â”œâ”€â”€ Rust core: window Â· rusqlite (SQLite) Â· spawns sidecars Â· system info
â”œâ”€â”€ Node engine sidecar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ the brain
â”‚   agents: OMA (bounded loops, crash-resume, JSON enforcement) + skills/*.md
â”‚   pipeline: @openmaic/generation â†’ DSL outline â†’ per-module scene builds
â”‚   queue: module-1 first, rest in background, prefetch next when current starts
â”‚   teacher events: speech / whiteboard / effect / quiz-verdict â†’ UI sprite hooks
â”‚   ingest: unpdf Â· @openmaic/importer Â· yt-dlp+ffmpeg+whisper.cpp (clip-aligned) Â· readabilityâ†’Scrapling
â”œâ”€â”€ Model: llama.cpp llama-server (chat, pinned flags) Â· Ollama /api/embed Â· Kev-0.8B (grading/routing)
â”œâ”€â”€ Opt-in sidecars: SearXNG (research) Â· Marker-fast/RapidOCR (PDF quality) Â· Kokoro (TTS, later)
â””â”€â”€ Storage: one SQLite file (documents, outlines, lessons, modules, progress, jobs, vectors)
```

## Honest limits (designed around, shown in-app)
- Your machine: 8B@16K split â‰ˆ 25â€“32 tok/s Â· 8B full-GPU â‰ˆ 45â€“55 Â· 14B â‰ˆ 7â€“11 Â· 32B needs 32GB RAM Â· **70B unreachable on 15.4GB by any strategy**. Class speed = these numbers, so Module 1 is deliberately small (3â€“6 scenes, â‰ˆ 5â€“15 min worst case) and the wait is productive.
- LaTeX-compiled exam PDFs need the Marker opt-in for equations/tables; scanned pages â†’ RapidOCR opt-in.
- Install â‰ˆ 580 MB (whisper models) + optional Python extras; compact fallbacks documented. v1 unsigned.

## Division of labor
- **Owner:** all UI craft â€” TeacherSprite art + state machine, screens, motion, illustration â€” against `plans/ui-spec.md` tokens + contracts.
- **Harness:** engine, agents, staggered generation, ingestion, ETA, packaging, plumbing.

## Build sequence (blueprint, 13 steps)
`0 scaffold+setup wizard â†’ 1 toolchain â†’ 2 model client â†’ 3 SQLite â†’ 4 ingestion(+YouTube clips) â†’
5 agents+skills+staggered queue+teacher events â†’ 6 outline (modules) â†’ 7 per-module scenes+video+grading â†’
8 UI integration (phases, sprite, player) â†’ 9 ETA screen â†’ 10 web research â†’ 11 tutor chat (M2) â†’
12 export+packaging`. M1 = 0â€“9; M2 = 10â€“11.