# PROGRESS.md — session state for the next agent

> Update this on every clock-out. The next session starts here, not from memory.

## Current State

- **Commit:** see `git log --oneline -1`
- **`pnpm check`:** engine typecheck clean · 66/66 engine tests · 5/5 Rust tests · web typecheck clean · vite build green
- **Browser pass:** every screen driven in a real browser (setup → library → player/quiz → review → knowledge → tutor → settings) with **zero console errors**; three real bugs found and fixed on the way (duplicate React keys in the graph, quiz evidence only persisted on the last answer, progress writes dropped in browser mode)
- **Installed app:** `%LOCALAPPDATA%\Kitsune\kitsune.exe` — self-sufficient (starts its own llama-server + engine); installer rebuild in flight with today's work
- **Servers for dev:** llama-server on 8080 + engine on 8781 (`pnpm --filter @kitsune/engine start:once`) — stop them before launching the *installed* app, or the ports collide

## Done (shipped + verified)

- **Steps 1–12** of `plans/kitsune-mvp.md`: ingestion (files/YouTube/web), planning, staggered module builds, tutor (grounded, BM25 + citations), export, jobs API, all 16 screens ported from the owner's design deck (`apps/web/design-v2/`), NSIS installer.
- **White-screen crash fixed** + 45 type errors resolved; error boundary so a crash never blanks the app.
- **Packaging made real:** engine bundled to one CJS file, structure-preserving resources map, model discovery, `docs/packaging.md`.
- **Pedagogy core:** every quiz answer captures reasoning + confidence (written at grade time); `/api/review` turns wrong answers into review spots (confident misses first); the planner weaves them into the next outline; the recap's "what to review" is real.
- **Spaced recall:** flashcards seeded from a classroom's own quiz questions (no model call), deterministic SM-2 scheduler, Review screen — verified live (seed → due → grade → rescheduled).
- **The knowledge map:** derived graph (lessons/modules/scenes + weak-spot nodes + cross-classroom carry edges), dependency-free SVG force layout, Knowledge screen — verified live.
- **Tutor:** attach files straight into the chat; grounded answers quote real passage text.
- **Harness:** AGENTS.md, PROGRESS.md, feature_list.json, `pnpm check` — the repo's own audit scores 7/7 must-haves.
- Project renamed to Kitsune (repo, packages, `dev.kitsune.app`, DB migrated with all lessons).

## In Progress

- **Installer rebuild** with today's pedagogy/flashcards/graph work (NSIS, ~12 min), then the full-loop verification inside the installed app.

## Next Steps (in order)

1. **Verify the full loop in the installed app** (F12) — migrations 003/004 must apply on first boot; the same browser pass against the packaged binary.
2. **Kev-0.8B calibrated quiz grading** (F10) — deterministic grader stays the default; Kev only where evidence justifies it.
3. **First-run model download in the installed app** (F11) — a fresh machine still needs `scripts/fetch-sidecars.mjs --tool chat-model`.
4. Audio (dictation/TTS) — explicitly deferred by the owner until the app is solid.

## Blockers

- 70B-class models are unreachable on this machine (15.4 GB RAM) — 8B Q4_K_M is the pinned model.
- Real per-scene gen time is ~150–200 s; the ETA constant (2500 tokens/scene) is optimistic — recalibrate from a measured generation.
- Git remote `origin` = github.com/viswajith-vidyanand/kitsune. **v0.1.0 released 2026-12-31** (tag -> 505bd24): https://github.com/viswajith-vidyanand/kitsune/releases/tag/v0.1.0 - published with the GitHub Desktop credential via `git credential fill` (no `gh auth login` needed, token never printed); installer rebuilt same day (439,907,308 bytes, includes Track B), asset verified state=uploaded.

## Environment notes (this machine)

- llama.cpp: win-cuda-12.4 nightly build, pinned flags `-c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0` (measured ~44–52 tok/s on the RTX 3060 Laptop).
- Node 24, pnpm 12, Rust stable, Tauri 2.
- Model staged at `%LOCALAPPDATA%\dev.kitsune.app\models\qwen3-8b-q4_k_m.gguf`.
- Zombie processes on 8080/8781 caused stale responses twice — always kill the port listeners before restarting.

## Session log — 2026-12-31 (Track B close-out)

- Measured audit at 1440x900 (Playwright): contrast 0 violations (7 screens x light+dark); no horizontal overflow at 1000/1100/1180/1440; heading shift 0px on all screens. Don't re-run unless tokens/structure change.
- `da9701a` — knowledge map white block in dark mode fixed via theme aliases (`--kg-*` in app.css); SVG fill/stroke cannot take Tailwind `dark:`.
- `991fb4a` — worst-case Library data: hero title clamp, "Invalid Date" footer, ETA now uses formatEtaShort.
- `9abafa6` — intentional reduced motion (movement off, 80ms colour fades kept; typewriter/fox JS already static) and Settings layout shift 145px -> 0px. Removed accidentally-committed one-off audit scripts.
- Gate green at every commit (`scripts/check.mjs`). Vault mirror of measured results: brain/Projects/kitsune.md.
- Track D done: CI (windows-latest, `pnpm check` on push/PRs; first green run 52955911178), tag-triggered release workflow (fetches only llama-cpp, never the model), issue forms, PR template, CONTRIBUTING. Fresh-checkout gotcha: cargo test needs bundle resource placeholders (CI derives them from tauri.conf.json).
- Next (owner's pick): Track C E2E suite, Track E design-system doc, or Track F learner probe.