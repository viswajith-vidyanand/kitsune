# LearnSmith — UI Specification (owner-built, animation-rich)

> This document is the contract between the harness and the UI. Build against it in React 19 +
> Vite + Tailwind 4 inside `apps/web`. You own everything visual: components, motion, illustration.
> The harness owns: the data contracts, the IPC surface, the DSL your player renders.
> Reference material: `@openmaic/renderer` exports (component inventory below) and the OpenMAIC
> classroom page (visual reference for slide playback). Your work: make it *better*, local-first,
> and unmistakably ours.

---

## 1. Product identity

LearnSmith is a **local-first learning companion**. The whole product feeling flows from three facts: everything runs on the user's machine, the model is theirs, and time is real (the ETA feature). Design implications:

1. **The machine is visible, not hidden.** GPU, tok/s, model name, ETA are first-class UI citizens — shown like an instrument panel, not logs. This is the app's signature.
2. **Calm and deep.** Long study sessions; dark-first palette; low-chroma surfaces; one accent color.
3. **Motion teaches.** Animation marks moments where the app hands control to the learner: a lesson opening, a scene arriving, an answer being judged. Everything else stays out of the way.
4. **Honest states.** Empty, extracting, slow-but-fine, and error all look intentional. A 30–75 min generation must *feel* paced, not broken.

## 2. Shell (Tauri window)

- Window: min 1180×760, default 1440×900, resizable. `decorations: false` — draw your own title bar.
- Title bar: 40px, drag region, app wordmark left, right side: window controls (Windows-style) + a **StatusChip** (model · tok/s or "idle") that doubles as a link to Settings.
- Left **AppRail**: 64px collapsed icons + labels only in Library; expands to 220px on pointer dwell/pin. Sections: Library, Intake (+), Now (jobs, badge count), Tutor (M2), Settings.
- Content area: max-width 1200 centered for Library/Intake; **full-bleed for Player** (overlays everything).
- Crash-resume: a "resume where you left off" affordance in the rail after an unclean exit.

## 3. Design tokens (define once in Tailwind theme + CSS vars)

**Color — dark first (light theme optional later):**

| Token | Value | Use |
|---|---|---|
| `bg` | `#0B0E14` | app background |
| `surface` | `#11151F` | cards, rail |
| `surface-2` | `#171D2B` | raised cards, popovers |
| `border` | `#232B3D` | 1px hairlines |
| `text` | `#E7EBF4` | primary |
| `text-dim` | `#8B94A9` | secondary |
| `accent` | `#7C6CFF` | primary actions, focus, brand |
| `accent-soft` | `#7C6CFF22` | hovers, selected |
| `ok` | `#45D483` | success, done |
| `warn` | `#F5B94A` | needsOcf, slow ETA |
| `danger` | `#F26D6D` | errors, cancel |
| `viz-1..4` | `#7C6CFF` `#45D483` `#F5B94A` `#5AC8FA` | charts/progress |

**Type:** UI = Inter (self-hosted, `@fontsource-variable/inter`); lesson *reading* content = Literata (serif, pairs with renderer slides); code/equations/mono = JetBrains Mono. Scale: 11/12/13/15/17/22/30/40 with 1.35 line-height for reading content.

**Space/radii:** 4px base scale (4,8,12,16,24,32,48). Radii: 8 (controls), 12 (cards), 18 (modals), 999 (chips). Shadows: one soft elevation only (`0 8px 24px #0006`).

**Motion tokens (the system's spine — everything references these):**

| Token | Value | Used for |
|---|---|---|
| `dur-fast` | 120ms | hovers, toggles, chips |
| `dur-base` | 200ms | cards, menus, state swaps |
| `dur-scene` | 360ms | scene arrival in player |
| `dur-moment` | 600ms | lesson open, answer verdict |
| `ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | entrances (expo-out) |
| `ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | state swaps |
| `spring-pop` | stiffness 340 / damping 26 | verdict stamps, toggles |
| `spring-float` | stiffness 180 / damping 24 | panels, sheets |

Global rule: `prefers-reduced-motion: reduce` → all durations →1 crossfade 120ms, no transforms.

## 4. Screens (each: purpose → layout → components → states → motion)

### 4.1 Library (home)
Purpose: the learner's shelf. Empty state teaches the loop in one glance.
Layout: header row (collections filter chips + sort) → responsive grid of LessonCards (min 260px) → right-side "Continue where you left off" rail when a lesson is in progress.
LessonCard: cover (first slide thumbnail or gradient + scene-type glyph), title, 2-line description, module/scene count, progress bar (scenes completed / quiz best), last-opened.
States: empty (illustrated dropzone CTA + one-line "drop a PDF, a folder, a YouTube link"), loading (skeleton cards), error (inline retry).
Motion: cards stagger-in on mount (30ms each, `ease-out`); hover lifts 2px + cover parallax 4px.

### 4.2 Intake
Purpose: get material in, preview the cost, start the job.
Layout: two columns. Left (60%): **SourceTabs** [Files · Folder · YouTube/Link · Web URL] → per-source dropzone (drag-drop or browse; the app reads bytes natively — no upload limits). Right (40%): **JobBrief** — requirement textarea (prefilled examples), source chips list, **ETAPreview** (model chip + "≈ 35–50 min" computed from Step-9 numbers + per-stage breakdown outline/scenes) + Create button (disabled with reason tooltip when model/tools missing).
Extraction rows (below sources): per-file card — icon, name, size, status (queued/extracting/ready/failed · failed = server's verbatim error), meta chips (pages, images, `needsOcf` warning chip with "Enable better extraction" upsell → Marker sidecar).
Motion: dropzone active = accent ring pulse (1.6s loop); file accepted = ripple + card morphs in; ETA number ticks up as scenes estimate refines.
States: no sources (prompt), mixed batches (one failed file must not block the batch), big files (>50MB = explicit warning chip, not a silent skip).

### 4.3 Now (jobs)
Purpose: make waiting feel instrumented, not broken.
JobCard: title, phase label (outline → scenes → narration), progress ring + `8/23 scenes`, live tok/s, ETA countdown (mono), running scene title (what it's writing right now), Cancel (confirm) + "run in background" minimize.
States: queued (calm pulse), running (tok/s sparkline), paused/failed (server error verbatim + Retry button when retryable), succeeded (→ "Open lesson" CTA + warning banner if `result.warning`).
Motion: progress ring sweeps; countdown digits roll; on scene-complete, micro-flash on the card's scene rail (23 dots).

### 4.4 Lesson Player (fullscreen overlay — the centerpiece)
Layout: 100% canvas stage (the renderer) + minimal chrome that auto-hides after 2s idle: top (lesson title, scene `3/23`, exit), bottom (prev/next, play/pause narration, scene-rail thumbnails, progress).
Scene types you render: **slide** (SlideCanvas + effects), **quiz** (bespoke QuizScene — below), **interactive** (renderer interactive/HTML scene; sandbox same-origin).
**QuizScene (named deliverable, you own it):** question, options (single/multi), submit → verdict stamp (`spring-pop`) → correct: ok stamp + `analysis` expands (maximum 3 lines, "show more"); incorrect: danger stamp + the correct answer highlighted + explanation. Short-answer: textarea → deterministic exact-match; else Kev semantic verdict with confidence — **below threshold → "review yourself" chip (never a silent wrong score)**. Score tracked → progress row.
Motion choreography (the app's soul — spend your budget here):
- **Lesson open** (600ms): curtain wipe from center, stage settles with 6px scale-up, controls fade in at +300ms.
- **Scene arrival** (360ms): slide scenes crossfade + 8px rise; quiz scenes wipe-in from left with the question leading; interactive scenes scale from 0.98.
- **Narration cue**: subtle bottom-bar waveform pulse synced to text (M1 = text track; M2 = audio).
- **Answer verdict** (600ms): stamp springs in, option rows re-tint, explanation height-animates.
- **Exit**: everything dims, Library card scales up to receive you.

### 4.5 Tutor (M2)
Chat panel (user bubbles right, tutor left), citations as inline chips opening the source chunk, "from your documents" scope chip. Empty state: suggested starter questions generated from the library.

### 4.6 Settings / Model
Sections: **Hardware** (GPU, VRAM, RAM, CPU — read from Rust) · **Model** (picker; per-mode measured tok/s table: full-GPU vs split vs heavy-offload; context slider 8–16K; health check; missing-context warning) · **ETA calibration** (re-run probe) · **Sidecars** (whisper status + model switcher EN/ML-HI; Scrapling venv; SearXNG toggle + one-click enable; Kev on/off) · **Skills** (bundled skill list, open in editor, create) · **About** (versions, third-party licenses incl. SearXNG AGPL notice).
States: every sidecar has installed/missing/failed with a fix action; never a dead toggle.

## 5. Component inventory (yours to build; contracts fixed)

**Bespoke:** AppShell, TitleBar+StatusChip, AppRail, LibraryGrid, LessonCard, SourceTabs, Dropzone, ExtractionCard, ETAPreview, ETAChip, JobCard, ProgressRing, SceneRail, PlayerChrome, QuizScene, TutorPanel, SettingsSections, SkillEditor, Toast.
**From `@openmaic/renderer` (do not rebuild):** `SlideCanvas`, `SlideElement`, `SlideRendererProvider`/`useSlideContext`, effects `HighlightOverlay`, `SpotlightOverlay`, `LaserOverlay`, `ZoomWrapper`, `useViewportSize`, `cn`. Import `@openmaic/renderer/fonts.css` equivalents after self-hosting fonts (§F5 fix).
**Rules:** new components in `apps/web/src/components/*`; motion helpers in one `motion.ts` (durations/easings exported as tokens); no per-component ad-hoc easings.

## 6. Data contracts (the UI's API surface — build against these)

- `GET /engine/api/lessons` → `{ lessons: [{ id, title, description, sceneCount, progress, createdAt }] }`
- `GET /engine/api/lessons/:id` → `{ id, title, dsl: <stage JSON per @openmaic/dsl> }` — the player renders this; **DSL is the contract** (scene types `slide | quiz | interactive`; quiz: `QuizContent` with `question.answer`, `hasAnswer`, `analysis`).
- `POST /engine/api/documents` (bytes from native dialog, no HTTP limits) · `GET /engine/api/documents` (status incl. `needsOcf`, `error` verbatim) · `DELETE`.
- `POST /engine/api/jobs` `{ requirement, documentIds[] }` → `{ jobId, pollUrl, eta }` · `GET /engine/api/jobs/:id` → `{ status, step, scenesGenerated, totalScenes, progress, result:{ classroomId, url, warning }, error, retryable }` · `POST /engine/api/jobs/:id/cancel`.
- `POST /engine/api/progress` `{ lessonId, sceneId, completed, quizScore }` · `GET`.
- Tauri `invoke('system_info')` → `{ gpu, vram, ram, cpu }` · `invoke('model_probe')` → `{ model, tokPerSec, ttftMs, contextLen }`.
- Kev grading: `POST http://127.0.0.1:8009/v1/systemone` `{ state, questions: { verdict: { type: "noul"|"score", ... } } }` → calibrated probabilities. UI never calls Kev directly; engine does and returns the verdict + confidence.

## 7. Build order (your handoff checklist)

1. Tokens + Tailwind theme + `motion.ts` + TitleBar/AppRail skeleton (Step 0 scaffold gives you this).
2. Library + empty state (static data OK).
3. Intake + ETAPreview (mock job creation).
4. Now/Jobs (mock poll loop).
5. QuizScene standalone (hardcode a DSL quiz JSON — the highest-risk component, build it first among player pieces).
6. Player shell + slide scenes via renderer + choreography §4.4.
7. Settings/Model + Hardware panel.
8. Wire to real contracts (§6); reduced-motion pass; empty/error/missing-sidecar pass.

Accessibility: keyboard full traversal, focus rings on `accent`, quiz operable by keyboard, contrast ≥4.5 on text, no motion-only feedback (verdicts are color+shape+text).

---

## 8. The phased classroom spine (v1.1 vision — precedence over §4 where they differ)

```
Phase 0 SETUP (once)     → Phase 1 CREATE → Phase 2 PLAN → Phase 3 CLASS BEGINS
   ① sprite intro (scripted)          sources (files or   module outline   Module 1 only
   ② pick your room (theme)           "find it for me")  review + ETA     ready in minutes;
   ③ guided setup w/ hover-hints                                      rest builds in background
   ④ "teach what's possible" micro-demos
Phase 4 TEACHING LOOP (module by module)                        → Phase 5 RECAP
   slides → interactive → live question → YouTube segment → understanding check → next module
```

**Phase 0 order matters** (owner's design): the sprite teaches *first* — a cold-open intro where
the teacher introduces itself and the app — **before** any configuration. Then the room, then
setup with the teacher narrating alongside you. The intro is scripted/static (the model isn't
configured yet — nothing may require it); once a model exists (M2) the teacher can improvise.

Screen priority for the teaching loop: the **stage is the teacher** — TeacherSprite occupies the
left third of the player; slide canvas right two-thirds; during questions the stage clears for the
QuizScene. On a phone-width window the sprite shrinks to a corner presence and never overlaps content.

## 9. TeacherSprite — the animated 2D teacher (your art, engine-driven)

**Engine → UI contract (already in the plan):** the engine emits a normalized event stream:
`{ type: "speech", text }` · `{ type: "point", target: elementId }` · `{ type: "whiteboard" }` ·
`{ type: "spotlight", rect }` · `{ type: "effect", name }` · `{ type: "quiz:verdict", correct, confidence }`.
You build the state machine that consumes them. **You own** the art + rig; the harness never makes
UI decisions for you.

**State set (minimum viable):** `idle` (blink + weight shift loop), `talk` (gesture cycle synced to
narration cue text), `point` (arm toward target; pairs with renderer's HighlightOverlay so the
point and the spotlight agree), `think` (quiz asked → pondering), `celebrate` (correct answer),
`encourage` (wrong/low-confidence), `write` (whiteboard scenes), `rest` (video scenes: steps aside).

**Implementation guidance (pick what suits your craft):**
- Ship v1 as frame-animated spritesheets on a canvas (full control, no runtime dependency, tiny bundle).
- Design the rig so a Live2D/Spine port later is possible (layered parts, named anchors) — optional upgrade.
- Animations reference the §3 motion tokens; `talk` cadence ≈ 3.2 glyphs/sec so it reads as synced to narration text.
- `prefers-reduced-motion`: static pose per state, no cycles.

**Asset contract (what the harness expects from you):** a manifest listing per state: frames (PNG sequence or atlas name), fps, loop flag, transition-in/blend (crossfade 120ms or cut), and anchor points for `point` targets.

### INTEGRATED — the teacher's actual rig (owner-built, imported this session)

The teacher is a **fox** with a canvas state machine, delivered as a self-contained playable page:
`apps/web/public/sprite/teacher.html` (26 KB; open `http://localhost:5173/sprite/teacher.html` in dev to
play it). 11 animation states, each a 4×2 frame grid — **sheets vendored locally** to
`apps/web/public/sprites/fox/*.png` (~924–978 KB each, ~10 MB total; the original CDN URLs were
ephemeral Google-Aida links — they are now zero-network).

**State map (rig → TeacherEvent intent):**

| Rig state | Engine events it serves |
|---|---|
| `idle` (hub) | default; auto-return after any state (`autoReturnToIdle`) |
| `pointing` | `point`, `hint`, `spotlight` |
| `thinking` | `think`, `ask` (question pending) |
| `happy` | `speech`/narration beats (closest to a talk state) |
| `celebrating`, `congratulating` | `celebrate` (correct answer / comeback-correct) |
| `disappointed`, `sad` | `encourage` (wrong answer — joke lands before help) |
| `pissed` | `effect` beat (sparingly — comedic, never on the learner) |
| `sleep` | long idle / `check_in` ("hellooo?") |
| `shouting` | reserved: milestone announcements |

**Palette note (Step 8 with owner):** the rig's own orange `#fb923c`/green `#22c55e` sits close to the
loft tokens (`--accent: #ffb84d`); final pass retints the rig to ride theme tokens so it survives
theme swaps. **Gap to close in Step 8:** a dedicated `talk` state (narration cadence §13) — `happy`
is the interim proxy.

## 10. VideoScene — embedded YouTube teaching segments

Rendered when a module interleaves a video: stage clears to a 16:9 player for the clip's
timestamp range (engine pre-computes ranges via chapter alignment), transcript strip below with
current sentence highlighted, **teacher commentary card before/after the clip** ("watch for X —
then I'll ask you about it"), and a mandatory check-for-understanding question on close.
States: clip loading (sprite "rest" pose + shimmer), clip failed (server error verbatim + skip),
clip done → question. A "watch later" queue badge on modules whose video segments haven't been fetched yet.

## 11. "Teach what's possible" — Phase 0 micro-demos

While hardware/model setup runs, the wizard teaches through playable fixtures (all local, no generation):
1. **Slide demo** — a pre-baked DSL slide; sprite `talk` states cycling.
2. **Live question demo** — the QuizScene with scripted verdicts (both outcomes).
3. **Video segment demo** — a 20-second bundled clip with transcript sync.
4. **"From your files" demo** — an intake card + extraction badge walkthrough.
Each ≤20 seconds, skippable, then setup completion. This is the anti-waiting-room: the user learns
the app *while* the first classroom's Module 1 builds.

### The onboarding arc (owner's ordering — intro first, then guided setup)

```
① COLD OPEN (30–40s, fully scripted, no model needed)
   The teacher introduces itself + what the app is. Short beats, each a micro-demo:
   "I live here." → wave/idle showcase · "these are slides" → slide flies in ·
   "I ask questions" → scripted quiz verdict · "video? sure" → 20s clip ·
   "your files? drop them and I read them" → intake card animates in. Skippable.
② PICK YOUR ROOM — theme gallery (§17), live-rendered preview cards with the teacher
   posing in each theme's treatment. Sets tokens for the whole app; changeable later
   in Settings → Appearance.
③ GUIDED SETUP — the teacher narrates each step (short in-character lines, static
   until the model is live), and every option carries a hover-hint (§18): tooltip +
   the teacher explaining it in a speech bubble with a gesture. Steps: Hardware
   (readout + why it matters) → Model (size vs speed tradeoff, context length) →
   Tools: whisper model, embeddings, Kev, optional SearXNG. Calibration runs as
   the "test the engine" finale.
④ DONE — "you're all set — what do you want to learn?" → Phase 1.
```

## 17. Theming system (owner: multi-theme customization)

**Architecture:** themes are **token sets + materials**, applied as CSS custom properties on
`<html data-theme="…">`; every component reads tokens only (no hard-coded colors anywhere).
A theme manifest ships as `themes/<id>/theme.json`:

```
{ id, name, tokens: { §3 colors/type/space/radii },
  materials: { grain (paper/grid/none), board (cork/chalk/hologram), textureOpacity },
  spriteTreatment: { rimLight, paperTape, glow }, motionOverrides: { durScene, springPop } }
```

**Launch themes (the proposals, user-selectable):**
- `midnight-loft` (§16 A — default; warm dark, paper textures, lamp amber)
- `neon-lab` (§16 B — cockpit dark, glass + glow) · `paper-chalk` (§16 C — light, hand-drawn)
- Room for more later (owner-owned; a theme is a folder, no code change).

**Rules:** light themes still ship the same instrument panels (mono gauges) — theme changes mood,
never information density; sprite treatments per theme (paper tape in loft, rim-light in lab);
`prefers-color-scheme` only selects the *default* theme, never overrides a user choice.

## 18. Settings hover-hint contract (the "teacher explains everything" system)

Every configurable option in the app carries hint metadata the UI renders on hover **and** focus
(keyboard parity — no mouse-only affordance):

```
{ id: "ctx", label: "Context length",
  hint: { what: "how much text the model sees at once",
          why:  "bigger = reads whole chapters, slower generation",
          teacher: "crank this up and I'll hold your whole module in my head — costs us a bit of speed." } }
```

Behavior: hover/focus → tooltip (what/why, 2 lines max) **and** the teacher's bubble animates in
(`speech` event with `teacher` line + `point` gesture at the control); control changes → optional
short reaction line ("ooh, 16k — we're serious now"). Owner-authored copy lives in
`apps/web/src/content/hints.ts`; engine supplies nothing here (static = no model dependency).
During Phase 0 these hints are the setup's entire teaching surface; later they persist in Settings.

---

## 12. Retention design system (the app's actual product)

**Design brief:** the app succeeds when a user *chooses* to come back tomorrow and finishes what
they started. Everything fluid, fun, and unhurried serves that. No dark patterns — no infinite
feeds, no fake urgency, no guilt notifications. The goal is to teach and let them leave satisfied.

**Principles (apply to every screen):**
1. **Momentum over gates** — there is always exactly one obvious next action; no dead ends, ever.
2. **Competence feedback** — every action shows its effect (mastery fill, streak, "3rd correct in a row").
3. **Genuine, variable rewards** — mastery moments and teacher-observes-you moments, not random loot.
4. **Autonomy** — skip ahead / go deeper / review anytime, no penalty; the learner sets pace.
5. **Visible growth** — the library fills up, mastery bars climb, "Module 3 finished while you were away".

**Mechanics inventory (all owned by engine + your UI):**
- **Learning streaks** — days with *any* learning (not minutes); gentle, resumable; never notification-guilt (local app; shown on open).
- **Per-topic mastery bars** — from quiz history weighted by confidence; decays slowly → the app *wants* you to review, honestly.
- **Review queue (spaced)** — every wrong/low-confidence answer re-enters at next-session / next-day / next-week spacing, woven into upcoming modules ("last week's weak spot appears 30 seconds from now").
- **Exit ticket** — module closes with a 2-question recap before the celebration lands.
- **Session summary** — what you learned, % correct, weak spots, "Next: Module 3 — 8 min" with a one-tap continue.
- **Continue-where-you-left-off** — always the primary CTA on open.
- **Homework-free completion states** — finished classroom gets a recap card (mastery recap, review queue count) — a reason to return, not a finish-line.

## 13. Teacher behavior system (the "fun classroom buddy" spec)

**Framing (corrected per owner):** not "a real teacher" — a **fun environment with character**.
The sprite is your companion *in* the classroom, not a lecturer at a chalkboard. Think cozy,
witty, a little cheeky, likes you — the energy of studying with a friend who happens to know the
syllabus. The pedagogy engine from the earlier draft still feeds it (hints, pacing, reviews), but
the *presentation* is play, not school.

**Inputs to behavior (from engine + UI):**
- Engine events: narration/speech, question asked, verdict (correct/incorrect + confidence), module transitions.
- Learner-state signals (UI → engine): time-to-answer, replays, dwell time per scene, idle >20s, hint requested, scene skipped, tutor question asked, prior history (SQLite `learner_mastery`, `review_queue`, `teacher_memory`).
- Output (engine → UI): a `BehaviorHint` stream — `greet | greet_returning | explain | explain_slower | point | write | ask | think | celebrate | encourage | hint | check_in | review_last_week | summarize | preview_next | pace_down | pace_up`.

**Behavior state machine (the buddy loop):**
```
greet (returning? "back for round two? nice." — playful, not registered-attendance)
 → settle (look up your mastery + review queue; decides tone for the session)
 → play-teach (explain + point + scribble on the whiteboard; banter beats between concepts)
 → check (a question; "ooh, tricky one" energy)
 → react:    wrong → hint ladder (nudge → narrower hint → worked example) → reteach differently
             right  → celebrate (calibrated: quick for streak, bigger for comeback-correct)
             idle   → "still there? want this another way?"  (not "are you paying attention")
 → recap     (module recap: what landed, what to revisit — exit ticket before celebration)
 → tease next ("next: Module 3, 8 min — and your old nemesis Z shows up in it")
```
**Buddy-mode behaviors (M1):** diagnose quietly at session start · teach→check→**reteach differently**
(never the same explanation twice) · hint ladder *before* answers · spaced reviews woven in as
"nemesis encounters" not homework · metacognitive transfer questions ("what happens if this
resistor doubles?") · pacing adaptation (dwell = slow down; speed-reading = skip ahead) · memory of
past struggle ("clampers got you last week — want the shortcut this time?") · **reactions to
session context: greets time-of-day, notices streaks, celebrates comebacks, reacts to being idle**
("hellooo? …did I lose you?").

**Persona (owner's character + these rules):** consistent, lightly witty, zero lectures, zero
tests-and-shame; ≤2 sentences per speech beat; celebrates effort *and* correctness differently;
optional learner name. **Fun rules:** jokes land on wrong answers *before* hints ("close! the
circuit's laughing at us, not you"), never explains twice the same way, uses your own examples
when it can, keeps a running gag per classroom (a mascot detail, a catchphrase — your art can
supply the hook), and never, ever says "any questions?" like a textbook. Memory is friendly
("you liked the derivations last time") — not surveillance.

**Memory storage (engine, SQLite):** `learner_mastery(topic, mastery, last_seen)`,
`review_queue(topic, due_at, origin)`, `teacher_memory(kind, key, value, updated_at)` — engine reads
these at module plan time so *the plan itself* adapts (weak topics get earlier slots + extra scene).

## 14. Juice & feedback (micro-details that make it *feel* good)

- Answer submit → spring-pop verdict; mastery bar animates fill; streak ring ticks.
- Sprite **tracks your cursor** during explanations (head/eye follow — the single cheapest "alive" detail); idles back to loop; **has ambient life**: stretches, glances at the slide, drums fingers during your thinking time, reacts to the lesson content itself ("ooh, a clamper — these guys bite").
- Scene arrival: parallax layers; companion steps *into frame* at module open, steps *out* for video scenes.
- Module/mastery milestones: dignified confetti burst once (never repeated spam).
- Wrong answers: no red-flash punishment — a gentle re-tint + the companion's hint *first*, the answer *after*; joke lands before help.
- Milestones celebrate *with* you, not at you.
- Sound: OFF by default; later optional Kokoro narration + subtle SFX (settings toggle).
- Everything respects §3 motion tokens; reduced-motion = static poses + crossfades only.

---

## 15. Sprite roster + load reality (owner question)

**Verdict: one full teacher sprite + one tiny ambient mascot. Two *full* characters = too much.**

- **Load reality:** sprite animation is browser canvas work — it does **not** touch the llama.cpp /
  whisper budgets that actually govern this app. A second *full* character costs you **art
  production** (you're drawing two characters × 6–10 states) and **attention** (two voices compete
  while the learner is trying to think) — not hardware.
- **The cheap win:** the teacher gets the full behavior state machine (§13). The mascot gets ~10
  frames total: 3-frame idle, blink, 2 reactions (nudge on streak, flinch on wrong answer), and
  lives in the corner / on library cards as branding. Nearly zero draw cost, adds life, steals no focus.

## 16. Visual direction proposals (owner to pick)

**A. "Midnight Study Loft" — RECOMMENDED.** Warm dark, not cold: base `#17141F` (deep indigo-brown),
paper-cream `#F3E9D7` for slide surfaces like notes pinned to a corkboard, accent lamp-amber
`#FFB84D` + chalk-violet `#8B7CF6`; subtle paper-grain texture on cards; the teacher stands on a
small rug/platform left-of-center like a friend at your desk; hand-drawn marker accents for
whiteboard scribbles and highlights. Feels: 2am, warm lamp, lo-fi, focused, a little nostalgic.
The tech side (tok/s, ETA, GPU chips) is deliberately **instrument-panel precise inside the cozy
shell** — mono type, thin gauges — so the machine shows without breaking the mood.

**B. "Neon Lab".** Dark tech: near-black + cyan/violet glow, glass panels, hairline grids; the
ETA/tok/s panels become cockpit HUDs; sprite gets rim-light hologram treatment. Feels: capable,
modern, cold. Risk: reads "developer tool", wrong for hour-long study sessions.

**C. "Paper & Chalk" (light).** Cream board, chalk textures, hand-drawn everything; charming and
distinct; but light-theme for long sessions + the instrument panels fight the paper aesthetic.

**Why A:** the study loop is long and emotional (streaks, weak-spot reviews, comebacks) — warmth
retains better than chrome, and your animation-rich UI will pop harder against a warm dark stage
than against another developer-dark clone. B's instrument language survives inside A as the
"machine room" (setup wizard, status chips) — cozy classroom, precise instruments.