# Kitsune

A local-first virtual classroom: bring your own files (PDF / PPTX / notes / YouTube / web) and a
team of local AI agents builds a course while an animated teacher teaches you topic-by-topic â€”
slides, interactive segments, live questions, video lessons. Your model, your machine, zero API cost.

## Docs (read in this order)

| File | What |
|---|---|
| `plans/OVERVIEW.md` | The product in one page (phases, architecture, honest limits) |
| `plans/decisions.md` | Every tech choice with verified evidence (6 subsystems) |
| `plans/kitsune-mvp.md` | The 13-step build blueprint |
| `plans/ui-spec.md` | UI contract: tokens, screens, motion, teacher behavior, themes |

## Layout

```
apps/web       React UI (Tauri webview) â€” owner-built per ui-spec.md
apps/engine    Node sidecar: agents, generation, ingestion, storage API
apps/desktop   Tauri v2 shell (Rust): window, SQLite, sidecar spawning
packages/core  Shared TS types (boundary-safe: no @openmaic/generation, no DB)
themes/        Theme manifests (Â§17) â€” midnight-loft is the default
skills/        Agent skill markdown (user-editable)
plans/         The documents above
```

## Rules

- **Import boundary** (enforced by ESLint in `apps/web`): web may import only
  `@openmaic/dsl` + `@openmaic/renderer` + own UI. `@openmaic/generation` and any DB code live in
  the engine only â€” the generation barrel is `node:fs`-backed and cannot run in the webview.
- **Single dsl version** enforced via `pnpm.overrides` (verify: `pnpm why @openmaic/dsl`).
- Local runbook (Rust/MSVC, llama.cpp flags, Ollama context, model pulls) lives in Step 1 of the
  blueprint â€” `scripts/setup-tools.md` lands there.

## Run (dev)

```bash
pnpm install
pnpm dev:engine    # http://127.0.0.1:8781/health
pnpm dev:web       # http://localhost:5173
pnpm desktop:tauri dev   # native window (Rust)
```
