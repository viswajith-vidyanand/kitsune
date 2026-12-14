# AGENTS.md — Kitsune operating manual

**What this is:** Kitsune — a local-first desktop app (Tauri + React webview + a Node
engine sidecar) that turns your PDFs/slides/YouTube/web pages into lessons taught by
an animated fox, running fully on your machine with llama.cpp. Zero API cost.

**Verify before you claim anything works** — run:

```
pnpm check      # engine typecheck + tests, web typecheck + build, Rust tests. Must exit 0.
```

A task is done when runtime evidence passes, not when code is written.

## Clock-in (every session)

1. Read `PROGRESS.md` — current state, in-progress work, next steps.
2. Run `pnpm check` to confirm a green baseline before touching anything.
3. Pick ONE feature: `F##` in `feature_list.json` (state planned → active).

## Clock-out (every session)

1. Update `PROGRESS.md`: current state (commit + test status), what moved, next steps.
2. Run `pnpm check`. Update the feature's state to `passing` **only if it passed** — never set `passing` by hand.
3. Commit one complete logical change. Explain *why* in the message.

## Hard rules

- **One feature active at a time.** Finish it (or park it honestly) before starting the next.
- **Never re-write the feature list to hide unfinished work.**
- **Ship the real UI.** Mockup ports must be complete — a placeholder screen is a bug, not a milestone.
- **Local-first is a constraint, not a preference.** No cloud dependency may enter the default path.
- **Measure, never promise.** ETAs come from a real probe of this machine (`cachedProbe`); no invented numbers in the UI.
- **The two runtimes share ONE SQLite file** (`%APPDATA%/dev.kitsune.app/kitsune.sqlite`). Migrations are single-sourced from `apps/desktop/src-tauri/migrations/` and must be added to BOTH the Rust list (`db.rs`) and the engine list (`storage.ts`).
- **The installed app must be self-sufficient** — `node scripts/bundle-engine.mjs` + `pnpm --filter desktop tauri build`; the app starts its own llama-server and engine (see `docs/packaging.md`).

## Architecture in one breath

```
apps/desktop (Tauri/Rust)  — window, SQLite core, sidecar supervisor (llama-server + engine)
apps/engine (Node/TS)      — agents (plan → generate → tutor), ingestion, storage, scheduler
apps/web (React)           — the webview UI; ports of the owner's design deck (design-v2/)
packages/core              — shared types ONLY (no DB, no generation re-exports)
apps/desktop/binaries/     — gitignored tools (llama-server, model GGUF, whisper, …)
```

## Where things live

| Concern | Location |
|---|---|
| Plan/build loop | `apps/engine/src/agent/` (`pipeline`, `queue`, `runner`, `scenes`, `review`, `scheduler`) |
| HTTP surface | `apps/engine/src/routes*.ts` |
| UI screens | `apps/web/src/screens/` (16 screens, all ported from `design-v2/`) |
| Fox teacher rig | `apps/web/src/components/TeacherSprite.tsx` |
| Design tokens | `apps/web/src/tokens.css` (from the owner's `kitsune_design_system.md`) |
| Packaging | `docs/packaging.md`, `scripts/bundle-engine.mjs` |
| Decisions | `plans/decisions.md` (D1–D25) + ADR-style notes in `plans/` |
| Blueprint | `plans/kitsune-mvp.md` (13 steps, all shipped) |

## Definition of done (three layers — never skip forward)

1. **Syntax/static**: `pnpm check` exits 0.
2. **Runtime behavior**: the feature answers correctly through the real engine (curl the route / drive the screen).
3. **System confirmation**: the *installed* app shows it working — the packaged binary, not just dev mode.

Layer 3 is required when a change crosses the engine↔UI boundary or touches packaging.