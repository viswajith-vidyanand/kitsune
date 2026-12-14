# PROGRESS.md — session state for the next agent

> Update this on every clock-out. The next session starts here, not from memory.

## Current State

- **Commit:** see `git log --oneline -1` (history: `git log --oneline | head -20`)
- **`make check`:** engine typecheck clean · 62/62 engine tests · 5/5 Rust tests · web typecheck clean · vite build green
- **Installed app:** `%LOCALAPPDATA%\Kitsune\kitsune.exe` — self-sufficient (starts its own llama-server + engine), live-verified against the real DB
- **Servers for dev:** llama-server on 8080 + engine on 8781 (`pnpm --filter @kitsune/engine start:once`) — stop them before launching the *installed* app, or the ports collide

## Done (shipped + verified)

- **Steps 1–12** of `plans/kitsune-mvp.md`: ingestion (files/YouTube/web), planning, staggered module builds, tutor (grounded, BM25 + citations), export, jobs API, all 16 screens ported from the owner's design deck (`apps/web/design-v2/`), NSIS installer.
- **White-screen crash fixed** (undefined `teacherState` in Setup) + 45 type errors resolved; error boundary added so a crash never blanks the app.
- **Packaging made real:** engine bundled to one CJS file, structure-preserving resources map, model discovery, `docs/packaging.md`.
- **Pedagogy core:** every quiz answer captures the learner's reasoning + confidence; `/api/review` turns wrong answers into review spots (confident misses first); the planner weaves them into the next outline; the recap's "what to review" is real.
- **Spaced recall:** flashcards seeded from a classroom's own quiz questions (no model call), deterministic SM-2 scheduler, Review screen.
- **Tutor:** attach files straight into the chat.
- Project renamed to Kitsune (repo, packages, `dev.kitsune.app`, DB migrated with all lessons).

## In Progress

- *(nothing mid-flight — pick the next `F##` from `feature_list.json`)*

## Next Steps (in order)

1. **Kev-0.8B calibrated quiz grading** (D17) — deterministic grader stays the default; Kev only where evidence justifies it.
2. **Bundle the model into a first-run download flow** — the fresh-machine path still needs `scripts/fetch-sidecars.mjs --tool chat-model`; the installed app should offer it.
3. **Re-verify the full loop in the installed app** after the pedagogy/flashcard work (migrations 003/004 must apply on first boot).
4. **Rebuild the installer** (it predates the pedagogy + flashcards work).

## Blockers

- 70B-class models are unreachable on this machine (15.4 GB RAM) — 8B Q4_K_M is the pinned model.
- Real per-scene gen time is ~150–200 s; the ETA constant (2500 tokens/scene) is optimistic — recalibrate from a measured generation.
- No git remote / no push — the owner confirms before any push.

## Environment notes (this machine)

- llama.cpp: win-cuda-12.4 nightly build, pinned flags `-c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0` (measured ~44–52 tok/s on the RTX 3060 Laptop).
- Node 24, pnpm 12, Rust stable, Tauri 2.
- Model staged at `%LOCALAPPDATA%\dev.kitsune.app\models\qwen3-8b-q4_k_m.gguf`.
- Zombie processes on 8080/8781 caused stale responses twice — always kill the port listeners before restarting.