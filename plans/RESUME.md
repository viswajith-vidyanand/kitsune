# Session state â€” resume here (2026-12-10, evening)

## Where we are
Blueprint: `plans/kitsune-mvp.md`. Done: **Steps 0â€“7** â€” foundation, tools, model/probe,
SQLite, ingestion (files/YouTube/web), skills+teacher events, outline/plan, and **scene
generation** (OpenMAIC engine + local AICallFn, staggered background runner, jobs API).

## Live facts worth knowing
- Step 6 plan smoke: 4 modules Ã— 4 scenes exam-weighted in 139s (via repair path).
- Step 7 generate smoke: 1 module (1 derivation slide + 1 quiz) built in ~6 min on the GPU â€”
  **â‰ˆ150â€“200s per scene**, not the 60s the model assumed. Slide-with-derivation scenes are the
  heavy ones (long structured output). ETA constant (`TOKENS_PER_SCENE = 2500`) is optimistic;
  real scenes run ~6000â€“9000 tokens incl. reasoning â†’ recalibrate from the first real lesson
  (ui-spec Â§6: measure, don't promise) before showing ETAs to users.
- A killed mid-build engine leaves the job `running` â†’ Rust boot sweep marks it failed; partial
  lessons already persisted survive (verified).

## Resume commands (Windows, from repo root)

```powershell
# 1. model server (GPU) â€” ~20s to load
apps\desktop\binaries\tools\llama-server.exe -m apps\desktop\binaries\tools\models\qwen3-8b-q4_k_m.gguf `
  -c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0 --host 127.0.0.1 --port 8080
# 2. engine (DB + routes) â€” another terminal
pnpm dev:engine          # http://127.0.0.1:8781/health
# 3. tests any time
pnpm --filter @kitsune/engine test    # 46 engine + 4 rust (cargo test in apps/desktop/src-tauri)
```

## Step 8 target (next session)
UI integration: `POST /api/generate` + `GET /api/jobs/:id` are live â€” bind **Now** (jobs),
**Player** (`GET /api/lessons/:id` renders `dsl.modules[].scenes[]` with the renderer +
TeacherSprite), **QuizScene** (deterministic grading on `content`), and the ModulePreparing
state from the job's `modulesReady/modulesTotal`.

## Pending owner items (UI, your lane)
- Art decisions: fox retint to terracotta tokens, mascot, setup-intro copy, module-preparing visual
- Port continues per `apps/web/BUILD.md` v2 (shell â†’ Hintable â†’ Setup arc â†’ Library â†’ NewClassroom)

## Process hygiene
Engine stopped at session end. If ports 8080/8781 are in use by a zombie:
`Get-NetTCPConnection -LocalPort 8080,8781 | % { Stop-Process -Id $_.OwningProcess -Force }`.

Last live proof: upload `feedback-in-amplifiers.pdf` â†’ `POST /api/plan` â†’ 4 modules Ã— 4 scenes,
exam-weighted, per-module ETAs (~190s/module), in 139s on qwen3:8b @44 tok/s.

## Resume commands (Windows, from repo root)

```powershell
# 1. model server (GPU) â€” ~20s to load
apps\desktop\binaries\tools\llama-server.exe -m apps\desktop\binaries\tools\models\qwen3-8b-q4_k_m.gguf `
  -c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0 --host 127.0.0.1 --port 8080
# 2. engine (DB + routes) â€” another terminal
pnpm dev:engine          # http://127.0.0.1:8781/health
# 3. tests any time
pnpm --filter @kitsune/engine test    # 41 engine + 4 rust (cargo test in apps/desktop/src-tauri)
```

## Step 7 target (next session)
`apps/engine/src/agent/scenes.ts` â€” per-module scene builder driven by
`@openmaic/generation` (`renderSceneContent`-equivalent: `renderScenePrompt` â†’ `generateSceneContent`
â†’ `generateSceneActions` â†’ `buildCompleteScene`) using our `createLocalAICall()`, one module at a
time through the staggered queue (`agent/queue.ts`), writing DSL lessons. Then jobs endpoints
(`POST /api/generate` â†’ `jobId`, `GET /api/jobs/:id` polling contract in BUILD.md port table) so
**Now / Player screens** get live data. Quiz grading (deterministic â†’ Kev later), VideoScene from
the chapter-aligned clips already produced in Step 4b.

## Pending owner items (UI, your lane)
- Art decisions: fox retint to terracotta tokens, mascot, setup-intro copy, module-preparing visual
- Port continues per `apps/web/BUILD.md` v2 (shell â†’ Hintable â†’ Setup arc â†’ Library â†’ NewClassroom)

## Process hygiene
Processes were stopped at session end (llama-server holds ~5GB VRAM). If ports 8080/8781 are in
use by a zombie: `Get-NetTCPConnection -LocalPort 8080,8781 | % { Stop-Process -Id $_.OwningProcess -Force }`.

## Repo state
`main` @ `feat(step6)` line â€” see `git log --oneline | Select -First 5`. Plans in `plans/`
(OVERVIEW, decisions, kitsune-mvp, ui-spec, BUILD in apps/web, RESUME here).
