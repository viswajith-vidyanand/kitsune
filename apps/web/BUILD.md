# Kitsune UI — Builder Dossier v2 (after the design import)

> The owner's design landed and is now the source of truth: `apps/web/design/
> stitch_character_sprite_animation_frames/` — design system md + 16 screen
> mockups + the fox sprite canvases. Tokens are ported into Tailwind v4
> (`src/tokens.css`, `@theme` + class-based dark). Default theme: Dark Chalkboard.

## 1. Port table — mockup → component → data binding

| # | Design file | Component | Binds to |
|---|---|---|---|
| 1 | `setup_1_cold_open` | `screens/SetupIntro.tsx` | static script (`content/onboarding.ts`); ends → 2 |
| 2 | `setup_2_pick_your_room` | `screens/PickRoom.tsx` | theme toggle (dark/light class on `<html>`) |
| 3 | `setup_3_hardware_model` | `screens/SetupHardware.tsx` | `GET /api/system/info`, `GET /api/config`, `POST /api/providers`, `<Hintable>` per option |
| 4 | `setup_4_calibration` | `screens/Calibration.tsx` | `POST /api/model/probe` → tok/s + ETA |
| 5 | `setup_5_what_s_possible` | `screens/WhatsPossible.tsx` | static micro-demos |
| 6 | `library_home` | `screens/Library.tsx` | `invoke('db_list_lessons')`, empty + continue states |
| 7 | `new_classroom` | `screens/NewClassroom.tsx` | `POST /api/documents` (files), `POST /api/ingest/link` (YouTube/web), topic mode; `GET /api/formats` |
| 8 | `plan_review` | `screens/PlanReview.tsx` | `POST /api/generate` (Step 6) → module map + per-module ETA |
| 9 | `the_player_classroom` | `screens/Player.tsx` | `invoke('db_get_lesson')` dsl + **`GET /api/teacher/events` (SSE)** |
| 10 | `quiz_scene` | `components/QuizScene.tsx` | DSL `QuizContent`, exact-match; Kev verdicts w/ "review yourself" |
| 11 | `video_scene` | `components/VideoScene.tsx` | chapter clips (aligned in Step 4b), transcript sync |
| 12 | `module_preparing` | `components/ModulePreparing.tsx` | job `step=module:preparing` states |
| 13 | `session_recap` | `screens/Recap.tsx` | progress + streaks (Step 3 tables) |
| 14 | `now_active_jobs` | `screens/Now.tsx` | `GET /api/jobs/:id` (Step 7) |
| 15 | `settings` | `screens/Settings.tsx` | hardware, providers, models+ETA, skills, themes, about |
| 16 | `tutor_chat` | `screens/Tutor.tsx` | M2 endpoints (later) |

**Fox sprite:** `fox_sprite_animations/code.html` is your canvas rig — port to
`components/TeacherSprite.tsx` (frame canvases already vendored under
`public/sprites/fox/`). State map unchanged (BUILD v1 §3).

## 2. Tokens — already shipped, don't re-invent

`src/tokens.css` = your design system 1:1 (fox `#D95D24`, sage `#648F7B`, honey
`#FDC57E`, full light+dark scales, gutters, radii, motion). Tailwind v4 usage:
`bg-light-surface-container dark:bg-dark-surface-container-low`,
`text-gutter-md` padding, `font-display/body/mono`, `dur-state/dur-slide`,
`ease-slide`. Dark mode is class-based (`<html class="dark">`, default dark).
Your mockups' Tailwind-CDN class names port **as-is**.

## 3. Shell constants (from your design)

36px title bar (custom, draggable) · 220px side rail (collapsible) · 1280px+
primary viewport · 8px spacing base · page margins 24–32px. (Supersedes the
earlier 40/64 spec in ui-spec §2 — yours wins.)

## 4. Self-hosted assets (zero network, done)

- Fonts: fontsource (Fredoka, Source Sans 3, Source Code Pro) bundled in-app
- Icons: Material Symbols Outlined woff2 in `public/fonts/` + `src/material-symbols.css`
- Fox sheets: `public/sprites/fox/*.png` (~10 MB)

## 5. Remaining UI build order (unchanged priority)

1. Shell (titlebar+rail per your mockups) → 2. Hintable → 3. Setup arc 1-5 →
4. Library → 5. NewClassroom (real upload endpoints live now) → 6. Now →
7. Player + TeacherSprite + QuizScene → 8. VideoScene → 9. PlanReview → 10. Recap
→ 11. Settings → 12. Tutor.

Endpoints you can build against today: everything in the port table marked with
a live route (documents/ingest/skills/teacher-events/config/probe/system-info)
plus the 12 Tauri `db_*` commands. `POST /api/generate` + jobs arrive with my
Steps 6-7 — build against the shape in the table, wire when it lands.