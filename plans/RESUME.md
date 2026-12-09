# Session state — resume here (2026-12-10)

## Where we are
Blueprint: `plans/learnsmith-mvp.md`. Done: **Steps 0–6** (foundation, tools, model/probe,
SQLite, ingestion, skills+events+queue, outline/plan). **Next: Step 7 — scene generation.**

Last live proof: upload `feedback-in-amplifiers.pdf` → `POST /api/plan` → 4 modules × 4 scenes,
exam-weighted, per-module ETAs (~190s/module), in 139s on qwen3:8b @44 tok/s.

## Resume commands (Windows, from repo root)

```powershell
# 1. model server (GPU) — ~20s to load
apps\desktop\binaries\tools\llama-server.exe -m apps\desktop\binaries\tools\models\qwen3-8b-q4_k_m.gguf `
  -c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0 --host 127.0.0.1 --port 8080
# 2. engine (DB + routes) — another terminal
pnpm dev:engine          # http://127.0.0.1:8781/health
# 3. tests any time
pnpm --filter @learnsmith/engine test    # 41 engine + 4 rust (cargo test in apps/desktop/src-tauri)
```

## Step 7 target (next session)
`apps/engine/src/agent/scenes.ts` — per-module scene builder driven by
`@openmaic/generation` (`renderSceneContent`-equivalent: `renderScenePrompt` → `generateSceneContent`
→ `generateSceneActions` → `buildCompleteScene`) using our `createLocalAICall()`, one module at a
time through the staggered queue (`agent/queue.ts`), writing DSL lessons. Then jobs endpoints
(`POST /api/generate` → `jobId`, `GET /api/jobs/:id` polling contract in BUILD.md port table) so
**Now / Player screens** get live data. Quiz grading (deterministic → Kev later), VideoScene from
the chapter-aligned clips already produced in Step 4b.

## Pending owner items (UI, your lane)
- Art decisions: fox retint to terracotta tokens, mascot, setup-intro copy, module-preparing visual
- Port continues per `apps/web/BUILD.md` v2 (shell → Hintable → Setup arc → Library → NewClassroom)

## Process hygiene
Processes were stopped at session end (llama-server holds ~5GB VRAM). If ports 8080/8781 are in
use by a zombie: `Get-NetTCPConnection -LocalPort 8080,8781 | % { Stop-Process -Id $_.OwningProcess -Force }`.

## Repo state
`main` @ `feat(step6)` line — see `git log --oneline | Select -First 5`. Plans in `plans/`
(OVERVIEW, decisions, learnsmith-mvp, ui-spec, BUILD in apps/web, RESUME here).