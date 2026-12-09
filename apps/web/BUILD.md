# LearnSmith UI — Builder Dossier

Everything you need to build the UI. Depth lives in `plans/ui-spec.md`; this file is
the execute-now version. Default theme: **Midnight Loft** (A).

## 0. What already exists (keep, extend, replace)

```
apps/web/src/tokens.css      §3 + §17 token system — KEEP, extend per theme
apps/web/src/app.css          app shell grid (.app-grid/.titlebar/.rail/.content) — KEEP
apps/web/src/motion.ts        motion tokens — KEEP
apps/web/src/App.tsx          Step-0 scaffold — REPLACE with router + phases
apps/web/src/components/TitleBar.tsx     KEEP (add data-tauri-drag-region — already there)
apps/web/src/components/AppRail.tsx       KEEP (extend with badges: active jobs count)
apps/web/src/components/SettingHintChip.tsx  §18 hover-hint demo — PROMOTE to <Hintable>
apps/web/src/content/hints.ts             your copy lives here — EXTEND to every setting
apps/web/public/sprite/teacher.html       YOUR fox rig (11 states) — port to <TeacherSprite>
apps/web/public/sprites/fox/*.png         11 vendored sheets — KEEP (respect theme retint)
```

## 1. Build order (acceptance per item)

1. **Tokens + theme switch** — wire `themes/*.json` manifests → `data-theme`; Settings has
   the theme gallery. Acceptance: swapping the manifest swaps every surface; nothing hard-codes a color.
2. **Hintable** (`<Hintable settingId>`): hover/focus → tooltip (what/why) + teacher speech bubble.
   Acceptance: keyboard focus fires it too; all Phase-0/settings options carry `hints.ts` entries.
3. **Phase 0 Setup arc** (scripted, no model): intro beats → theme pick → guided setup with
   narration → calibration "test the engine". Acceptance: cold open plays <60s, skippable.
4. **Library** — lesson cards + empty state. Acceptance: empty state teaches the loop in one glance.
5. **Intake** — dropzone (files/PPTX/PDF/images), YouTube/video URL box, web URL box, topic-mode
   request; extraction cards w/ status + needsOcf chip. Acceptance: mixed-batch failures visible per file.
6. **Now (jobs)** — job cards: phase, progress ring, scenes n/total, tok/s, ETA countdown, cancel.
   Acceptance: "next module being prepared" is a designed state, not a spinner.
7. **Plan review** — module map from the outline (editable order/skip). Acceptance: per-module ETA chips.
8. **Player** — the centerpiece: `<TeacherSprite>` stage-left + scene canvas + scene rail +
   player chrome. Acceptance: quiz correct/incorrect verdicts; reduced-motion pass.
9. **QuizScene** — build FIRST among player pieces (highest risk): DSL `QuizContent`, exact-match,
   Kev verdicts with the "review yourself" threshold state, exit-ticket recap. 
10. **VideoScene** — clip + transcript sync + teacher commentary + check-for-understanding.
11. **Settings** — hardware panel, providers (add/remove, key in, slots), models + ETA table,
    skills list, about/licenses.

## 2. Tokens (Midnight Loft)

```
bg #17141f · surface #1f1b2b · surface-2 #272134 · border #322b45
text #f0e9dd · text-dim #a89fb4 · accent #ffb84d · accent-soft #ffb84d24
violet #8b7cf6 · ok #45d483 · warn #f5b94a · danger #f26d6d · paper #f3e9d7
viz #8b7cf6 #45d483 #f5b94a #5ac8fa
fonts: Inter (UI) · Literata (lesson reading) · JetBrains Mono (gauges/code/equations)
radii 8/12/18 · shadow 0 8px 24px #0006 · rail 64 · titlebar 40
motion: fast .12 · base .20 · scene .36 · moment .60 · easeOut (.16,1,.3,1) · spring 340/26
grain: 5% noise overlay on cards · cork-dot pattern behind slides
```

## 3. TeacherSprite (your fox, on the stage)

- Source rig: `apps/web/public/sprite/teacher.html` — 11 states as 4×2 frame grids.
- State map (engine `TeacherEvent` → rig state): speech→happy · point/hint/spotlight→pointing ·
  ask/think→thinking · celebrate→celebrating/congratulating · encourage→disappointed/sad ·
  effect→pissed (sparingly) · long-idle→sleep · milestone→shouting · default→idle (auto-return).
- Stage: left third, on a small rug platform; steps INTO frame at module open, OUT for video.
- Cursor tracking: head/eye follow during explanations (cheapest aliveness). Ambient: finger-drum,
  content reactions ("ooh, a clamper — these guys bite"), "hellooo?" on idle.
- Step 8 with me: wire the event stream; theme retint (rig orange #fb923c → accent token).

## 4. Data contracts (build against these now)

Engine (localhost:8781, dev proxy `/engine`):
```
GET  /health                  { success, status, version, step }
GET  /api/config              { modelBaseUrl, modelName, contextLen, registry }
                               registry: { providers:[{id,name,baseUrl,hasKey,models[]}], slots{chat,embeddings} }
GET  /api/system/info         { gpu, vramGb, ramGb, cpu, cores }
POST /api/model/probe         → { model, contextLen, tokPerSec, ttftMs, eta... }
GET  /api/model/probe         → { cached, tokensPerScene }
POST /api/providers           { id, name, baseUrl, apiKey?, models[] }  → registry (key never returned)
```

Tauri (`invoke("db_…")`, Step 3 — ready):
```
db_health · db_sweep_jobs · db_list_documents · db_add_document
db_list_lessons · db_get_lesson · db_add_lesson · db_get_job · db_add_job · db_update_job
db_set_progress · db_get_progress
```

DSL (`@openmaic/dsl`, boundary-safe): scenes are `slide | quiz | interactive | video`;
lesson JSON = `{ id, title, description, dsl }`; player renders `dsl`.
Renderer components (reuse, don't rebuild): `SlideCanvas`, `SlideElement`, effects
`HighlightOverlay/SpotlightOverlay/LaserOverlay/ZoomWrapper`, `useSlideContext`.

Coming in Step 4/6/7 (build the UI shape first, wire later):
```
POST /api/documents (bytes, X-Material-Filename) → { materialId, status, needsOcr, ... }
GET/DELETE /api/documents/:id
POST /api/generate { requirement, documentIds[] } → { jobId, pollUrl, eta }
GET  /api/jobs/:id → JobSnapshot { status, step, modulesReady, modulesTotal,
                                   scenesGenerated, totalScenes, etaSecondsRemaining,
                                   tokPerSec, result{lessonId,url,warning}, error, retryable }
```

## 5. Type bullets (use `@learnsmith/core`, already defined)

`DocumentRecord` `LessonSummary` `JobSnapshot` `TeacherEvent` `SettingHint` `SystemInfo`
`ModelProbe` — add UI-only types in `apps/web/src/types.ts`.

## 6. Dev loop

```bash
pnpm dev:engine        # 8781 (model server must run: pinned flags in scripts/setup-tools.md §3)
pnpm dev:web           # 5173
pnpm desktop:tauri dev # native window (optional for UI work)
```

## 7. Open art decisions for you (your lane)

1. Fox art style refs (the rig is currently neon-ish — retint to loft amber/violet?)
2. Mascot concept (the tiny corner companion, §15) — same forest, smaller, simpler?
3. Phase-0 intro script tone (your copy goes in `apps/web/src/content/onboarding.ts`)
4. Scene "being prepared" visual (workbench? easel? chalk outline?)

Don't wait on me for #1–#4 — they're yours; I need only the final tokens.