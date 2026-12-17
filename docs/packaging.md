# Packaging — how the installed Kitsune app works

The installed app is self-sufficient: it starts its own llama-server and engine.
Nothing in this file runs at install time (no post-install scripts); it all
happens at app boot via `apps/desktop/src-tauri/src/sidecar.rs`.

## One command to rebuild the installer

```bash
node scripts/bundle-engine.mjs   # 1. stage resources + regenerate the resources map
pnpm --filter desktop tauri build   # 2. build the NSIS installer
```

`bundle-engine.mjs` (idempotent) produces `apps/desktop/src-tauri/resources/`:

| path | what |
|---|---|
| `engine/engine.cjs` | the whole engine esbuild-bundled to ONE CJS file (better-sqlite3 external) |
| `engine/node_modules/better-sqlite3/` | the native addon + lib (win prebuilds only) |
| `skills/` | the teacher's markdown skills |
| `migrations/` | the SQL migrations, single-sourced with the Rust core |
| `openmaic-prompts/` | @openmaic/generation's Markdown templates/snippets |
| `tools/` | llama-server.exe + its CUDA/ggml DLLs (not the zips, not the model) |
| `node/node.exe` | a Node runtime for the bundled engine |

It also **rewrites the `bundle.resources` map in tauri.conf.json** from the actual
tree. That map must be explicit file → subdir entries: Tauri's array/glob forms
flatten every resource into the install root, which breaks the Rust paths.

## The model is NOT in the installer

The 4.7 GB GGUF ships out of band. The app looks for it at, in order:

1. `KITSUNE_MODEL` env var (absolute path)
2. `%LOCALAPPDATA%\dev.kitsune.app\models\qwen3-8b-q4_k_m.gguf` (staged)
3. the repo's `apps/desktop/binaries/tools/models/…` (dev only)

A fresh machine stages it with `node scripts/fetch-sidecars.mjs --tool chat-model`
(or any Qwen3-8B GGUF renamed to `qwen3-8b-q4_k_m.gguf`). Until then the app opens
and the teacher explains the model is missing — it never fakes generation.

## What the supervisor does at boot (`sidecar.rs`)

1. Spawns `tools/llama-server.exe -m <model> -c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0 --host 127.0.0.1 --port 8080` with cwd = tools/ (the DLLs live there).
2. Spawns `node engine/engine.cjs` with the env the bundle needs:
   `KITSUNE_ENGINE_HOME` (probe cache + providers.json), `KITSUNE_SKILLS_DIR`,
   `KITSUNE_MIGRATIONS_DIR`, `KITSUNE_OPENMAIC_PROMPTS_DIR`,
   `LEARNSMITH_DB` = the SAME `%APPDATA%/dev.kitsune.app/kitsune.sqlite` the Rust
   core opens (one DB, two runtimes — never AppLocalData), port 8781.
3. Watches both ports for up to 240 s and logs honest readiness.
4. Kills both on exit. This happens from `RunEvent::Exit`, NOT from `Drop`: on
   Windows tao closes via `std::process::exit`, which never unwinds, so
   `Drop for Sidecars` would never run and llama-server would leak on every
   close (it then holds port 8080 hostage until reboot). `Drop` stays only as a
   backstop for non-normal exits. If a healthy llama-server is already
   answering on 8080 the supervisor ADOPTS it instead of spawning a second copy.
5. A supervisor thread reaps a sidecar that dies AFTER boot (crash, OOM, port
   taken): it logs it, emits a `sidecar-died` event so the UI can go honest, and
   sweeps jobs that could never finish. The readiness watcher is one-shot and
   covers only the boot path.

Logs: `%LOCALAPPDATA%\dev.kitsune.app\logs\{llama-server,engine}.log`.

## The webview

Dev: vite's `/engine` proxy → 127.0.0.1:8781 (unchanged `tauri dev` loop).
Packaged: `apps/web/.env.production` sets `VITE_ENGINE_URL=http://127.0.0.1:8781`
so the built webview calls the sidecar directly.

## Install

`pnpm tauri build` → `apps/desktop/src-tauri/target/release/bundle/nsis/Kitsune_0.1.0_x64-setup.exe`
(~420 MB; the DLLs compress well). Silent per-user install:

```
Kitsune_0.1.0_x64-setup.exe /S            → %LOCALAPPDATA%\Kitsune\kitsune.exe
Kitsune_0.1.0_x64-setup.exe /S /D=C:\dir  → explicit dir
```

`scripts/../install-and-verify.mjs` (repo root) does install → launch → verify in
one shot; it also frees ports 8080/8781 first (dev servers would collide).

## Dev vs installed — what differs

| | dev (`tauri dev`) | installed |
|---|---|---|
| engine | `pnpm --filter @kitsune/engine start:once` (tsx, repo) | bundled CJS from resources |
| llama-server | you start it (servers-run book) | supervisor starts it |
| webview → engine | vite proxy `/engine` | direct `127.0.0.1:8781` |
| engine home | repo `.kitsune/` | `%APPDATA%/dev.kitsune.app/engine/` |
| DB | same file | same file |