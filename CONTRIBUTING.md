# Contributing to Kitsune

Kitsune is a local-first desktop classroom (Tauri + React + a Node engine
sidecar) that turns your own files into lessons taught by a local model on
your GPU. Contributions are welcome — small, focused PRs land fastest.

Before opening an issue, search the existing ones. Use the issue templates
for bugs and feature requests.

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 24 (see `.nvmrc`; `>=22.19` required) | |
| pnpm | 12.21.0 (pinned via `packageManager`) | Enable Corepack to get the pinned version: `corepack enable` |
| Rust stable + MSVC build tools | current stable | Only needed for the desktop shell (`apps/desktop`) |
| Git | any recent | |

Kitsune targets Windows (NSIS installer, CUDA llama.cpp build). The engine
and web UI can be developed without the native shell; see `README.md`
("Build from source") for the full local loop.

## Setup

```bash
git clone https://github.com/viswajith-vidyanand/kitsune.git
cd kitsune
pnpm install --frozen-lockfile
node scripts/fetch-sidecars.mjs --tool llama-cpp   # runtime the desktop shell spawns
node scripts/bundle-engine.mjs                     # stages resources/ (Tauri validates these paths at build time)
pnpm check   # the gate: engine typecheck + tests, web typecheck + build, Rust tests
```

Downloaded tools and the model are **not** in git:

```bash
# llama.cpp runtime — needed to build/run the desktop shell and the installer
node scripts/fetch-sidecars.mjs --tool llama-cpp

# media ingest (YouTube/audio) if you are working on that path
node scripts/fetch-sidecars.mjs --tool yt-dlp,ffmpeg

# the 4.7 GB local model — only needed to actually generate lessons
node scripts/fetch-sidecars.mjs --tool chat-model
```

Alternatively place any Qwen3-8B GGUF at
`%LOCALAPPDATA%\dev.kitsune.app\models\qwen3-8b-q4_k_m.gguf`. Until a model
is staged the app opens and explains that it is missing — nothing is faked.

## Develop

Root scripts: `pnpm dev:web` (Vite UI), `pnpm dev:engine` (engine on
:8781), `pnpm --filter desktop tauri dev` (native shell), `pnpm desktop`
(Tauri CLI passthrough). The README's "Build from source" section has the
exact sequence, including starting `llama-server` by hand.

## Before you push

Run the gate:

```bash
pnpm check
```

CI runs the identical command on Windows for every push to `main` and every
pull request. If it is red locally, it will be red in CI — fix it first.

For installer/packaging changes, also prove the bundle builds:

```bash
node scripts/bundle-engine.mjs
pnpm --filter desktop tauri build
```

## Commits and pull requests

- Use [Conventional Commits](https://www.conventionalcommits.org/):
  `fix(web):`, `feat(engine):`, `docs:`, `test(engine):`, … Say **why** in
  the body — the code already says what.
- Keep PRs focused on one outcome. For anything UI-facing, attach a
  screenshot at the shipped size (1440×900) and describe what you ran to
  test it. A test that only asserts nothing proves nothing — make sure it
  would fail if the behaviour broke.
- Never commit: API keys or `providers.json`, the model GGUF, downloaded
  binaries under `apps/desktop/binaries/`, or the local SQLite database.

## Reporting bugs

Use the bug template. The most useful artifact is usually a log from
`%LOCALAPPDATA%\dev.kitsune.app\logs\` (`sidecar.log`, `engine.log`,
`llama-server.log`) — paste the relevant lines and redact any keys first.
