# Kitsune â€” Local-First Learning Harness (Blueprint v4, external-tools integrated)

> **Objective:** A **desktop executable app** (not browser) that turns a user's own local
> material â€” files, YouTube links, videos, photos, presentations, web pages â€” into studyable
> interactive lessons using a **local model** (Ollama/LM Studio, zero API cost), driven by a
> **multi-agent runtime with bundled skills**, and that tells the user **how long generation
> will take on their machine** before it starts.
>
> **M1:** files/YouTube/PPTX/web â†’ lesson â†’ study player, inside a Tauri desktop app.
> **M2:** tutor chat grounded in the user's documents.

## What changed from v1 (and why)

| Change | Driver |
|--------|--------|
| App shell = **Tauri v2 (Rust core + React UI)**, not browser | "actual executable app, not browser" |
| Ingestion expanded: **yt-dlp + ffmpeg + whisper.cpp** (YouTube/video/audio), **PPTX import**, photos, **web pages** | "browse the web, access YT links, videos, photos, presentations" |
| New **multi-agent runtime + skills system** (`skills/*.md`, role agents, orchestrator) | "harness multiple AI agents... bundle in the skills the harness may use" |
| New **ETA + model-advisor module** (hardware probe â†’ measured tok/s â†’ per-lesson estimate) | "give the user a time estimate based on the model on their computer" |
| Storage moved to **rusqlite inside the Rust core** (TS facade over Tauri commands) | Tauri architecture; avoids better-sqlite3 in packaged app |

## What changed from v3 (user-requested external tools)

| Addition | Source (verified) | Integration |
|----------|-------------------|-------------|
| **Scrapling** web-fetch escalation | D4Vinci/Scrapling, 109kâ˜…, BSD-3 | Step 10 tier-2 fetcher (JS-rendered/anti-bot pages): Python sidecar, `page.markdown()` RAG-ready output; readability stays tier-1 |
| **AirLLM** â€” oversized-model layer streaming | lyogavin/airllm, 44kâ˜…, Apache-2.0 ("2.8T inference, single 4GB GPU") | Optional inference mode in D16; ETA screen reports its (slow) measured tok/s honestly |
| **Kev** â€” corrected: NOT a VRAM tool | jaredpalmer/kev, 10.6kâ˜…, Apache-2.0 | Calibrated decision models (0.8B/4B/9B/27B). Optional local classifier (quiz grading, orchestrator routing thresholds); **D17, pending owner decision** |
| **Obscura** â€” corrected: it is NOT a search engine | `h4ckf0r0day/obscura` 39.4kâ˜… Apache-2.0 (verified) â€” a Rust **headless browser** (V8 + CDP, Windows binary, ~57MB Docker) | **Refiled to tier-4 fetch watchlist** (Step 10) â€” potential Chromium/Playwright replacement, NOT a search backend. `jaredpalmer/obscura` 404 â€” owner's recollection was of the wrong product |
| **Whoogle â€” REJECTED (dead)** | `benbusby/whoogle-search` 11.5kâ˜… MIT, **archived 2026-08-14**; README banner 24 Jul 2026: "no longer returns search resultsâ€¦ Google killed the last User-Agent" | Removed from all candidate lists â€” kills the entire no-JS Google-scraping class of "free search" shortcuts |
| **exo** â€” multi-device model cluster | exo-lab/exo 404'd this session | **Unverified** â€” re-verify at Step 1; optional "bigger than one machine" mode in D16 |

## What changed from v2 (adversarial review folded in)

| Finding | Fix applied |
|---------|-------------|
| F1 upload limits (Fastify multipart 1 MiB) | **Closed by architecture**: files arrive via native Tauri dialog/drag-drop, no HTTP upload path; export is client-side. No multipart defaults in the app. |
| F2 duplicate `@openmaic/dsl` (0.x semver excludes 0.14.0 from `^0.13.1`) | Step 0 gains `pnpm.overrides` pinning dsl 0.14.0 + `pnpm why` verify; D1/risk rows corrected |
| F3 Ollama default `num_ctx=4096` silently truncates; VRAM math overstates fit | Runbook sets `OLLAMA_CONTEXT_LENGTH=16384`; `LEARNSMITH_MODEL_CONTEXT` config + health echo; env assumptions revised (8B Q4 at 8â€“16K ctx **with partial CPU offload**; 4B alternative); ETA budget stated (5â€“15 tok/s â†’ scene 2â€“5 min â†’ 5-unit lesson **30â€“75 min**) |
| F4 renderer renders slides only â€” quiz UI is custom build | Step 8 splits player into slide player + **bespoke `QuizScene` component** (named deliverable, own verify) |
| F5 renderer fonts from `https://file.maic.chat` CDN | Step 8 first task: download the 6 woff2 families, self-host, import local CSS; export inlines the same files; risk row added |
| F6 `@openmaic/generation` root barrel is `node:fs`-backed â†’ cannot run in webview | **D13**: engine runs as a **bundled Node sidecar** (`apps/engine`), spawned/maintained by Rust core; UI never imports generation |
| F7 jobs strand `running` after restart | Boot sweep in SQLite (`running â†’ failed(server restarted)`), cancel command, resume option in UI |
| F8 webâ†”server proxy/CORS | UIâ†”engine over localhost HTTP (bound `127.0.0.1`, ephemeral token); Vite dev proxy config documented |
| F9 unpdf 3 API details (mergePages, empty-text scans, inspectPages) | Step 4 states exact options + committed fixtures (synthetic 20-page text PDF + 1-page image-only PDF) |
| F10 export scope understated | Step 12 defines client-side export route w/ Markdown-first fallback; references upstream `build-standalone-player.mjs` as pattern |
| F11/F12 sqlite pins | better-sqlite3 `^13.2.0` prebuild note (tests only); sqlite-vec `^0.1.9` Windows prebuild verified â†’ risk row downgraded to prerequisite + 30-min smoke first |
| F13 renderer peers float `>=` | Step 0 pins `motion ^12, echarts ^6, shiki ^3, tailwindcss ^4` |
| F14 doc precision | D1 rollback nuance (schema artifacts + validate/normalize copied too); README lists all Ollama pulls; tools bind 127.0.0.1 |

## Decision Records

| # | Decision | Rationale | Rollback |
|---|----------|-----------|----------|
| D1 | Base = extract published `@openmaic/*` npm packages (dsl 0.14.0, generation 0.3.37, renderer 0.2.7, importer 0.3.1 â€” verified on npm) | Adopt proven lesson engine + player + PPTX import; fork inherits Next.js monorepo + PostgreSQL + upstream drift | Escape requires copying dsl's JSON-Schema artifacts + validate/normalize and rebuilding the player; renderer peers + self-hosted fonts add work â€” not free, but bounded |
| D2 | Skip `@openmaic/storage`; own SQLite in Rust core (`rusqlite`) | storage is Postgres/server-coupled; Tauri gives native Rust core where SQLite is trivial | No lock-in |
| D3 | Model layer = OpenAI-compatible client â†’ local server (Ollama default `http://localhost:11434/v1`; LM Studio same shape) | `@openmaic/generation` takes injected `AICallFn`; backend-swappable in config | One config line |
| D4 | Stack = **Tauri v2 + Rust core + React 19 + Vite + Tailwind 4 + rusqlite**; pnpm workspace | Native exe, system webview, direct OS access for sidecars/db | â€” |
| D5 | Structured outputs: `parseJsonResponse` + DSL validate + bounded retry; agents emit strict JSON with schema echo | Small local models break JSON more often; engine ships repair primitives | Bigger model in config |
| D6 | PDF via `unpdf@3`; PPTX via `@openmaic/importer` | maintained, no native deps / real layout import | Swap behind interface |
| D7 | Media: **yt-dlp (pinned EXE) + system ffmpeg + whisper.cpp (pinned build)**; transcript via local ASR | zero API cost; all ship Windows binaries | Whisper model size is config |
| D8 | Web: fetch + **@mozilla/readability** (no keys). Optional **SearXNG** connector (self-host or public instance list) | "0 cost whatsoever"; degrades gracefully to direct fetch | Toggle in settings |
| D9 | **ffmpeg licensing pin**: ship the **LGPL** ffmpeg build (not gyan GPL essentials) or document GPL obligations | App distribution must respect FFmpeg license | See Step 12 |
| D10 | Skills = markdown files (`skills/*.md`, frontmatter `name`/`description`), runtime-loaded, user-editable; 4 starter skills bundled | Mirrors proven skill pattern (OpenMAIC, MIT); users can extend without code | Skills are just files |
| D11 | repo `C:\Users\Asus\dev\kitsune`; **no GitHub push until owner confirms** | user requirement | â€” |
| D12 | git direct mode until `gh` installed (absent) | verified | â€” |
| D13 | **Engine = Node sidecar** (`apps/engine`, bundled node binary via Tauri sidecar API), owns generation + agents + DB writes via localhost API; UIâ†”engine over `127.0.0.1` with ephemeral token | `@openmaic/generation` root barrel is `node:fs`-backed (Loader) â†’ webview-unsafe (F6); sidecar also survives UI reloads and fixes stranded jobs (F7) | If a pure-webview path is ever needed, only the `./browser` subpath is importable â€” engine stays server-side regardless |
| D14 | **Single dsl version enforced**: root `package.json` `pnpm.overrides["@openmaic/dsl"]="0.14.0"`; verified by `pnpm why @openmaic/dsl` (exactly one) | 0.x semver: `^0.13.1` excludes 0.14.0; dsl ships strict validators (`additionalProperties: false`) â€” cross-copy mismatch is rejection-class (F2) | â€” |
| D15 | **Web fetching tiers**: (1) Rust reqwest + readability; (2) **Scrapling Python sidecar** for JS-rendered/Cloudflare pages; (3) tier-3 Scrapling StealthyFetcher on opt-in; (4) watchlist: **obscura** Rust headless browser (Apache-2.0, Windows binary, ~57MB) as future Chromium replacement. SEARCH = **SearXNG optional sidecar** (AGPL, separate process only â€” never vendored; Docker primary, venv-Python fallback; off by default; DDG-lite last-resort throttled fallback â€” works today but breaks silently; Whoogle rejected: dead/archived; Firecrawl paid; crawl4ai redundant) | "search the web" must survive the real web; Scrapling is the verified stealth/RAG-markdown tool | Tier-1 only = JS pages skipped |
| D16 | **Bigger-than-VRAM inference strategy** (honest ladder, per decisions.md Â§3'): (a) **llama.cpp `llama-server` partial GPU offload + layer split with PINNED flags** `-c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0` (8B@16K split â‰ˆ 25â€“32 tok/s; full-GPU 8B@8â€“12K â‰ˆ 45â€“55); (b) **AirLLM REJECTED for product** (0.09â€“0.35 tok/s, no HTTP/tool-calling); (c) **clustering = future** (llama.cpp `--rpc` needs custom build + proof-of-concept caveats; exo `exo-explore/exo` has zero Windows nodes); (d) **quant ladder Q3_K_XL before model downgrade**. Machine floor stated plainly in-app: 32B needs â‰¥32GB RAM; **70B-class is unreachable on 15.4GB by any strategy**. | "I don't wanna limit the AI to my VRAM" â€” the truthful answer is measured layer splits, and the app shows the cost before you commit | Switch mode in settings; revert to native Ollama any time |
| D17 | **Kev ADOPTED (owner approved)**: `jaredpalmer/kev-0.8b` (Apache-2.0, runs on 4GB GPU, validated 8K ctx) served locally via `kev.serve` on 127.0.0.1:8009 â€” OpenAI-py-installed `uv` venv, **never `pip install kev` (PyPI name collision â€” different package)**. Uses: (a) quiz semantic grading of short answers behind deterministic exact-match (calibrated confidence threshold â€” below threshold â†’ "review yourself" instead of auto-score), (b) orchestrator routing as calibrated `choice` questions (skill selection, escalation), (c) later: needsOcf/quality triage. VRAM note: coexists with llama-server + embedder; unloads when idle | Calibrated probabilities replace prompt-guessing; MIT-family license | Feature-flagged off; deterministic fallbacks always exist |
| D18 | **Obscura**: repo 404 at `jaredpalmer/obscura` â€” superseded by tier-4 finding `h4ckf0r0day/obscura` (Rust browser watchlist) | Don't build against an unverified repo | â€” |
| D19 | **UI is built by the OWNER from `plans/ui-spec.md`** â€” Step 0 scaffolds the shell (tokens, routing, placeholders); Step 8 integrates the owner's animation-rich screens. The spec defines screens, tokens, motion system, component inventory, and the exact IPC/data contracts to build against | Owner's stated strength is animation-rich UI | n/a |
| D20 | **Unsigned v1 (owner: skip Azure)**: self-signed dev certs, SmartScreen warning on first run, signing deferred until distribution justifies ~$10â€“30/mo Azure | Zero cost; keep shipping | Revisit when public release nears |
| D21 | **Piper REJECTED (owner confirmed skip)**: GPL-3.0 aggregation gray-zone not worth it â€” **Kokoro-82M via sherpa-onnx is the only TTS** (Apache-2.0, 54 voices, no Python) | â€” | â€” |
| D22 | **Provider registry (owner: "any AI provider of their choice")**: `providers.json` in the app data dir â€” user adds any OpenAI-compatible provider (local llama.cpp/Ollama/LM Studio, or cloud: OpenAI/Anthropic-via-compatible/DeepSeek/NIM/Nvidia-GLMâ€¦) with their own key, stored locally, never in the repo; engine resolves **slots** (chat/embeddings) per provider; keys never cross the sidecar boundary. Mirrors the verified OpenMAIC `openmaic.yml` pattern we researched. UI: Settings â†’ Providers (ui-spec Â§18 hover-hints apply). | user choice > purity; local stays the default | config file only; delete to reset |
| D24 | **The engine spawns sidecars, not Rust**: yt-dlp/ffmpeg/whisper-cli are child processes of the Node engine (child_process + timeout + kill). The Rust core stays window/SQLite/system-info only â€” one tool-owning process beats two. tool paths: `LEARNSMITH_TOOLS_DIR` (default `../desktop/binaries/tools` relative to the engine) | one owner, TS orchestration, no capability dance | â€” |
| D25 | **Product name: Kitsune** (owner pick â€” the fox teacher). Repo/package ids stay `kitsune` (rename is cosmetic, late); user-facing names (window title, wordmark, README, installer) move to Kitsune this step | brand coherence with the mascot | revert = strings change |
| D23 | **Fine-tuned future (owner: "tailormade" model)**: roadmap only for M1. The verified pattern exists â€” jaredpalmer/kev ships a `kev-finetune` **agent-skill pipeline** (interview â†’ generate labeled teaching data â†’ LoRA fine-tune ~$1 for 4B on Modal â†’ serve). Kitsune's skill system (Step 5) + quiz history (Step 7) are exactly the labeled-data source such a pipeline would consume; revisit after M1 ships | do not derail M1 | â€” |

## Import Boundary Rule (Step 0, enforced by lint/test)

- `apps/web` (webview UI) may import **only** `@openmaic/dsl` + `@openmaic/renderer` + own UI code. Zero `node:*` externals in its bundle (`pnpm --filter web build` check).
- `apps/engine` (Node sidecar) owns `@openmaic/generation`, ingestion, agents, sidecar spawning.
- `packages/core` public barrel must not transitively export generation or DB code.

## Verified Toolchain (checked against sources this session)

- yt-dlp: latest release `2026.12.06`, PyInstaller Windows EXEs âœ“
- whisper.cpp: `v1.9.6` (Nov 2026), Windows + CUDA builds âœ“
- ffmpeg: **already installed** (9.0.1 gyan essentials build) âœ“ â€” but see D9 for the packaged build
- npm verified: `@openmaic/dsl 0.14.0`, `@openmaic/generation 0.3.37`, `@openmaic/renderer 0.2.7`, `@openmaic/importer 0.3.1`, `unpdf 3.0.0`, `better-sqlite3 13.2.0` (bundled N-API prebuilds for win32-x64/Node 24 â€” no VS Build Tools), `sqlite-vec 0.1.9` (Windows prebuild via optionalDependencies), `@mozilla/readability 0.6.0`, `@electric-sql/pglite 0.6.3`
- External tools verified this session: **Scrapling** (GitHub D4Vinci/Scrapling, 109kâ˜…, BSD-3, MCP server + `scrapling[fetchers]` + RAG markdown), **AirLLM** (lyogavin/airllm, 44kâ˜…, Apache-2.0), **Kev** (jaredpalmer/kev, 10.6kâ˜…, Apache-2.0 â€” decision models, NOT inference offload), yt-dlp 2026.12.06, whisper.cpp v1.9.6
- Unverified / pending: **exo** â€” corrected to `exo-explore/exo` (48.7kâ˜…, exists; zero Windows nodes â€” cluster mode deferred), **Obscura** (404 at jaredpalmer/obscura â€” replaced by tier-4 finding `h4ckf0r0day/obscura` Rust browser), **piper TTS** (GPL â€” legal sign-off only)

## Environment Assumptions (revised per F3)

- Windows, Node v24.19, pnpm 12, git âœ“ (`gh` absent â†’ direct mode).
- **Ollama must be run with `OLLAMA_CONTEXT_LENGTH=16384`** (or Modelfile `num_ctx`), else the default 4096 silently truncates document-scale prompts.
- Machine: RTX 3060 Laptop 6 GB (shared w/ display), RAM 15.4 GB â†’ **`qwen3:8b` Q4_K_M at 8â€“16K ctx with partial CPU offload** (~5â€“15 tok/s expected; a scene â‰ˆ 2â€“5 min; a 5-unit/15-scene lesson â‰ˆ **30â€“75 min**). Alternatives: `qwen3:4b` for full-GPU 32K; `qwen3:14b` Q4 if RAM allows slower decode. This budget is exactly what the ETA feature measures per machine â€” never hard-coded.
- Model pulls needed: `qwen3:8b` now; `nomic-embed-text` at M2.
- OpenMAIC checkout at `C:\Users\Asus\dev\OpenMAIC` is a **read-only reference**, not a build input.

## Dependency Graph (v3)

```
Step 0 (Tauri scaffold + overrides + peers) â”€â”¬â”€â†’ Step 1 (toolchain bring-up)
                                             â”œâ”€â†’ Step 2 (engine core: model client + AICallFn + probe)
                                             â”œâ”€â†’ Step 3 (Rust SQLite core + facade)
                                             â”œâ”€â†’ Step 4 (ingestion: files/PPTX/YouTube/web)
                                             â””â”€â†’ Step 5 (skills + agent runtime + engine sidecar API)
Step 6 (outline agent) â†’ Step 7 (scene agents) â†’ Step 8 (UI: intake/library/player + ETA widget)
Step 7 â†’ Step 9 (ETA + model advisor screen)      Step 5 â†’ Step 10 (web research agent)
Step 3+7 â†’ Step 11 (tutor chat, M2)               Step 8+9 â†’ Step 12 (export + packaging + licenses)
```

Parallel lanes: 2, 3, 4, 5 after 0/1. Then serial 6â†’7â†’8, with 9, 10, 11 parallelizable after their deps.

## Steps (one commit each, cold-start executable)

### Step 0 â€” Tauri foundation
**Brief:** pnpm workspace: `apps/web` (Tauri v2 + React 19 + Vite + Tailwind 4), `apps/engine` (Node sidecar), `apps/desktop` (Tauri Rust shell), `packages/core` (shared TS types), `skills/`. Root `package.json`: **D14 override** (`pnpm.overrides` dsl 0.14.0) + pinned peers (motion ^12, echarts ^6, shiki ^3, tailwindcss ^4). Import Boundary Rule as an ESLint `no-restricted-imports` rule. README: vision + runbook (Rust+MSVC, **Ollama with `OLLAMA_CONTEXT_LENGTH=16384`**, pulls list, sidecar note). **Phase 0 Setup wizard scaffold** (scripted sprite-intro sequence â†’ theme gallery/`data-theme` system per ui-spec Â§17 â†’ hardware panel, model/tool checklist with **hover-hint contract Â§18**, calibration button) as placeholder screens for the owner to build out; Â§3 tokens exposed as CSS custom properties from day one. `.gitignore` (`*.sqlite`, `target/`, `.env.local`, `binaries/`).
**Verify:** `pnpm tauri dev` opens empty native window; `pnpm why @openmaic/dsl` shows exactly one version; `pnpm --filter web build` empty-but-clean.
**Exit:** empty Tauri window runs; override rule green.

### Step 1 â€” Toolchain bring-up (documented + scripted)
**Brief:** `scripts/setup-tools.md` + `scripts/fetch-sidecars.mjs`: pin yt-dlp EXE, **ffmpeg LGPL build** (D9), **whisper.cpp built in-repo (CPU + CUDA variants; releases are source-only) + models `ggml-large-v3-turbo-q5_0` (EN) and `ggml-medium-q5_0` (Malayalam/Hindi) + Silero VAD; `whisper-server` mode over 127.0.0.1** (decisions.md Â§3), **llama.cpp `llama-server` (official win-cuda-12.4 build) as the chat server with pinned flags `-c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0` (never default `-c 0`: `--fit` shrinks ctx to its 4K floor and assumes unlimited RAM); Ollama kept **for embeddings only** (`ollama pull embeddinggemma-2:270m` + `qwen3:8b` chat fallback)**, **Python 3.12 sandbox (`python -m venv tools/venv`) + `pip install "scrapling[fetchers]"`** (D15 tier-2), optional **AirLLM** (D16b), **Kev-0.8B via `uv` venv (`uv sync --extra serve`; `kev.serve --run jaredpalmer/kev-0.8b --port 8009`; NEVER `pip install kev` â€” PyPI collision)** (D17 adopted), optional **sherpa-onnx + Kokoro-82M int8** (TTS). Sidecars â†’ `apps/desktop/binaries/` (gitignored; `THIRD_PARTY_LICENSES` per tool, started here). First task: **re-verify exo** (D16c) â€” clone/check; if dead, drop the cluster mode with a plan note.
**Verify:** script downloads all; pinned paths run (`yt-dlp --version`, whisper-cli, `python -c "import scrapling"`); Ollama answers a test completion **and `/api/show` reports `context_length=16384`** (else README warning shown); exo verdict recorded.
**Exit:** every external tool present, version-pinned, license-documented; exo decided in-or-out.

### Step 2 â€” Engine core: model client + AICallFn adapter + speed probe
**Brief:** `apps/engine`: OpenAI-compatible fetch client (baseUrl/model/context from env `LEARNSMITH_MODEL_*`); `generateJson` with bounded retry + `parseJsonResponse` (from `@openmaic/generation/browser`); `createLocalAICall(): AICallFn` (typed against generation's `AICallFn`); **throughput probe**: fixed 512-token ask, timed â†’ tok/s + TTFT, cached by (model, quant, ctx) signature; ETA primitives from outline/scene counts. Preconditions for smokes stated: Ollama running + model pulled + ctx â‰¥ 8192.
**Verify:** `pnpm smoke:model` prints reply + tok/s (asserts â‰¥1 tok/s so a CPU spill fails loudly); forced-malformed test asserts repair.
**Exit:** `createLocalAICall()` works; probe reproducible Â±10%.

### Step 3 â€” Rust SQLite core + TS facade
**Brief:** Rust: `rusqlite` (bundled), schema `001_init.sql` (`documents, outlines, lessons, progress, jobs, skills, learner_mastery, review_queue, teacher_memory, chunks(m2)`), migration runner, Tauri commands `db_*`; boot sweep `UPDATE jobs SET state='failed', error='server restarted' WHERE state='running'` (F7); `POST /api/jobs/:id/cancel`. TS facade in `apps/engine` (via localhost API to Rust or direct command invoke per final D13 wiring). Tests: Rust in-memory + engine-side integration.
**Verify:** UI button writes/reads a row end-to-end; migration idempotent; sweep test (insert running job, boot â†’ failed).
**Exit:** CRUD + job lifecycle from TS.

### Step 4 â€” Ingestion orchestrators (all local)
**Brief:** One `Ingestor` interface (`canHandle`, `extract â†’ Document`). Implementations: PDF (`unpdf@3`, `extractText(bytes, { mergePages: true })` + per-page metadata; **scanned detection via `inspectPages`** â€” `textLength - invisibleTextLength < 20 && imageCoverage > 0.8` â†’ `needsOcr`; image-only PDFs return empty text, **no throw**; `maxImageSize` passed to `getDocumentProxy`), TXT/MD, **PPTX** (`@openmaic/importer` â†’ text + slide images), **images** (stored as scene media), **YouTube/video/audio** via Rust sidecar commands (`yt-dlp -j` â†’ best audio â†’ ffmpeg 16k wav â†’ `whisper.cpp` â†’ timestamped transcript + chapters **â†’ chapter-aligned clip metadata for embedded video scenes**, so a lesson can interleave "watch this 3-min segment" with slide teaching), **web page** via fetch + readability. Each writes `Document` + `extraction.status` with actionable errors. **Committed fixtures**: synthetic ~20-page text PDF + 1-page image-only PDF (cold-executable without the owner's library).
**Verify:** unit tests per ingestors (YouTube test opt-in against a pinned short CC video); `pnpm smoke:ingest <path-or-url>` prints stats incl. pages/images/needsOcr; failure paths surface errors verbatim.
**Exit:** every listed source type produces deterministic text/media.

### Step 5 â€” Skills + multi-agent runtime + engine sidecar API
**Brief:** `apps/engine` + `packages/core/agent`: `Skill` type (`name`, `description`, body) + loader/validator for `skills/*.md` (user-editable, hot-reload); 4 bundled skills: `exam-prep`, `deep-research`, `concept-explainer`, `quiz-writer`. Runtime: role registry (orchestrator, researcher, analyst, outline-planner, scene-writer, quiz-writer, media-curator), message types, **bounded loop** (max steps, max repairs, token budget per job), orchestrator planâ†’dispatchâ†’collect with structured JSON I/O + repair; all I/O through `AICallFn`; **routing decisions go through Kev-0.8B `choice` questions (D17) with calibrated-confidence thresholds** (below threshold â†’ default route + flag), deterministic fallbacks if Kev is absent. **Staggered generation queue**: outline = module manifest; builder generates **Module 1 first**, then remaining modules in the background; prefetch of module N+1 starts when module N opens; each module transitions `planned â†’ preparing â†’ ready` in the jobs table so the player can show "being prepared" states. **Learner-state + teacher behavior loop**: UI streams signals (time-to-answer, replays, dwell, idle, hint, skip, tutor asks) to the engine; engine writes `learner_mastery`, `review_queue` (spaced), `teacher_memory` to SQLite, and emits `BehaviorHint` events (greet/explain_slower/celebrate/encourage/review_last_week/summarize/preview_next) that TeacherSprite consumes â€” module plans adapt to weak topics (earlier slots + extra scene) per ui-spec Â§13. **Sidecar API** (D13): localhost `127.0.0.1:<port>` + ephemeral token in URL/header; Rust spawns engine on app start, health-probes, restarts on crash; UI calls engine only.
**Model tier: strongest** (most failure-prone). **Teacher event stream**: engine emits normalized teacher actions (`speech`, `point`, `whiteboard`, `spotlight`, `effect`, `quiz:verdict`) over the sidecar API â€” the UI's TeacherSprite subscribes and animates from these; nothing UI-specific leaks into the engine.
**Verify:** unit test with **fake AICallFn** runs a scripted 3-agent job to a valid DSL outline+scenes; repair/limit tests; sidecar spawn/health/restart test; smoke includes **`--units 1` mode** so a real-model run finishes in minutes; module queue test (plan â†’ module1 ready â†’ background module2 transition `plannedâ†’preparingâ†’ready`).
**Exit:** end-to-end deterministic offline multi-agent job behind the sidecar API.

### Step 6 â€” Outline agent
**Brief:** `generateOutline` = researcher+analyst skills: summarize documents (long-doc chapter split, one attempt; prompts bounded to configured context), optional web-research augmentation (Step 10 hook, skippable), outline prompt (schema echo, "JSON only"), DSL validate/normalize.
**Verify:** `pnpm smoke:outline` â†’ validated outline (5â€“10 units) with types from DSL; malformed-reply test asserts retry+error with snippet.
**Exit:** outline round-trips through DSL normalize.

### Step 7 â€” Scene agents (writer + quiz + media curator)
**Brief:** `generateLesson(outline, aiCall, skills)`: per unit dispatch scene-writer (slides: `renderScenePrompt`â†’`generateSceneContent`â†’`generateSceneActions`), quiz-writer (quiz scene via same engine), media-curator (place ingested images on slides; **video material â†’ embedded video scene keyed to chapter/timestamp ranges, wrapped by teacher commentary + a check-for-understanding question**). **Quiz grading (M1): deterministic exact-match first; Kev-0.8B semantic grading for short answers with confidence threshold â†’ below-threshold answers self-marked "review yourself", never silently wrong-scored (D17)**. Serial queue, concurrency=1, progress events â†’ `jobs` table; failures carry `scene:{i}:{stage}` coordinates; partial lesson preserved; cancel + resume supported.
**Verify:** `pnpm smoke:lesson --units 1` â†’ DSL-valid; kill-mid-scene test keeps completed scenes; retry from failed scene works.
**Exit:** full local-only lesson generation from outline.

### Step 8 â€” Desktop UI: intake, library, player, jobs
**Brief:** React UI (webview) â€” **authored by the OWNER from `plans/ui-spec.md` (D19)**; Step 0 scaffolds tokens/routing/placeholders for the owner to build on. **Phased experience (ui-spec Â§8â€“Â§11)**: `Phase 0 Setup wizard â†’ Phase 1 Create classroom (sources: files OR "find it for me") â†’ Phase 2 outline review + ETA â†’ Phase 3 class begins (Module 1 ready; rest building in background) â†’ Phase 4 teaching loop (slides â†’ interactive â†’ live question â†’ YouTube segment â†’ understanding check â†’ next module) â†’ Phase 5 recap`. Components: (a) **Intake**: drag-drop files, PPTX/PDF/images, YouTube/video URL box, web URL box, topic-mode research request; extraction badges (incl. scanned-PDF warning); (b) **Library**: classrooms list, open/delete+continue; (c) **Player** â€” (1) slide scenes via `SlideCanvas`/`SlideElement` + effects; (2) bespoke **QuizScene** reading DSL `QuizContent`, checking `question.answer` locally, tracking score into progress (F4: named deliverable, own verify); (3) **VideoScene** (yt-dlp clip + transcript-synced playback + teacher commentary interstitial); (4) **TeacherSprite** â€” animated 2D teacher driven by the engine's teacher-event stream (speech/point/whiteboard/spotlight/effect/quiz:verdict states; reacts to answers); (5) "next module being prepared" states designed as part of the loop. (d) **Jobs/Now**: progress + live step + **ETA** (Step 9). **Fonts first-class task**: download the 6 renderer woff2 families once, self-host from `apps/web/public/fonts/`, import local CSS in the player entry (F5). **"Teach what's possible"**: Phase 0 wizard doubles as a guided tour with playable micro-demos (sample slide, live question, video segment, sprite demo) built from local fixtures. Owner-built screens ship behind the same contract; Step 8 = integrate + verify (manual smoke with Kev grading path + background module build included).
**Verify:** manual smoke in `pnpm tauri dev`: ingest a real PDF â†’ generate 1-unit lesson â†’ study it; quiz correct (score recorded) and incorrect (explanation shown) paths; Vite dev proxy to engine configured (`/engine` â†’ `127.0.0.1:<port>`, token injected); **zero external font requests** in network log with CJK slides.
**Exit:** a real lesson from a real file is studyable in the native app.

### Step 9 â€” ETA + model advisor screen
**Brief:** Settings/Model screen: detected hardware (Rust: GPU name/VRAM, RAM, CPU), **inference mode selector** (D16): native Ollama (full-GPU / partial-offload / heavy-offload), AirLLM disk-streaming (opt-in, warns "single-digit tok/s"), cluster (only if exo verified); measured throughput per (model Ã— mode) (Step 2 probe, re-runnable), tokens-per-lesson estimate from generated outline â†’ **ETA before job start** + live re-estimate during run; recommendation ("6 GB VRAM â†’ qwen3:8b Q4 @16K w/ offload"). OLLAMA_CONTEXT_LENGTH check surfaced here if unset.
**Verify:** ETA for a known 6-unit outline within Â±30% of actual in one smoke run; hardware panel populated; missing-ctx warning renders; each enabled mode shows its own measured tok/s so the user picks with real numbers.
**Exit:** ETA shown in UI and used in the job creation dialog.

### Step 10 â€” Web research agent (zero cost)
**Brief:** `researcher` skill: **tier 1** `fetchPage` (Rust reqwest + readability); **tier 2** Scrapling sidecar (`StealthyFetcher`/`Fetcher` + `page.markdown()`) for JS-rendered or Cloudflare-gated pages â€” classified per-URL, tier 2 opt-in per domain; **search**: reserved sidecar slot for self-hosted search (**Obscura â€” pending link, D18**; SearXNG verified fallback, instance list in config, 3s timeout, fail-soft). Results stored as `Document`s with source URL + fetched-at; citations rendered in lessons and tutor answers. Legal guardrail: robots-respecting crawl delay on tier 2, no login-walled content.
**Verify:** fetch a known article (tier 1) and a known JS page (tier 2, Scrapling) â†’ cleaned markdown in doc store; dead-search-instance test falls back; only expected network egress is the fetched pages themselves.
**Exit:** lesson generation can incorporate web sources with citations.

### Step 11 â€” (M2) Tutor chat grounded in your documents
**Brief:** chunk documents (~800 tok, overlap 100); embeddings via Ollama `nomic-embed-text`; vectors in `sqlite-vec` (Windows prebuild verified; **30-min `loadExtension` smoke as first task**, BM25 fallback if unavailable); chat command â†’ top-k retrieve â†’ grounded answer `{ answer, citations[] }`; chat panel UI.
**Verify:** answer-only-in-PDF question cites the right chunk; empty-retrieval path says "not in your documents".
**Exit:** grounded Q&A over the user's own corpus, fully local.

### Step 12 â€” Export + packaging + onboarding + licenses
**Brief:** (a) **Export**: client-side `/export/:lessonId` route in `apps/web` â€” renders all scenes offscreen (reference pattern: upstream `scripts/build-standalone-player.mjs`), serializes `outerHTML` + inlined `<style>` + self-hosted fonts into a Blob download; **fallback: Markdown export + resume-in-app for M1** if the single-file bundle slips. (b) **Packaging**: `pnpm tauri build` â†’ NSIS/MSI; bundle sidecars (yt-dlp, ffmpeg LGPL, whisper.cpp + model) with complete `THIRD_PARTY_LICENSES` (FFmpeg LGPL/GPL, yt-dlp, whisper.cpp MIT, OpenMAIC MIT attribution); (c) **Onboarding**: Ollama missing â†’ guide + deep link; model not pulled â†’ one-click pull; context-length warning; tool check panel; unsigned-build warning + later code-signing note.
**Verify:** install on a clean Windows user â†’ onboarding completes â†’ one lesson generates end-to-end; exported file opens offline (Markdown always, HTML when shipped).
**Exit:** distributable installer + reproducible build instructions in README.

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Local model JSON breakage stalls agents | repair + DSL validate + bounded retries; error coordinates surfaced; bigger model in config |
| Ollama default 4096 ctx truncates document prompts | `OLLAMA_CONTEXT_LENGTH=16384` runbook + startup check + ETA budget communicates 30â€“75 min/lesson honestly |
| Tauri + Rust toolchain setup friction (MSVC) | Step 1 scripted bring-up; fallback documented (LLVM/MinGW) |
| Sidecar bundling + licenses (ffmpeg GPL) | D9: ship LGPL ffmpeg; licenses step explicit |
| yt-dlp/YouTube breakage (extractor churn) | pinned version + update command in README; failure surfaced verbatim |
| whisper.cpp speed on 6 GB VRAM | default `small.en-q5_1`; GPU vs CPU config; ETA shows transcript cost before run |
| renderer fonts are CDN-hosted upstream | self-hosted at Step 8; audit with CJK slides |
| renderer renders slides only; quiz is custom UI | named QuizScene deliverable in Step 8 |
| `@openmaic/*` 0.x range drift creates duplicate dsl copies | D14 override + `pnpm why` verify |
| sqlite-vec on Windows | prebuild verified (F12); Step 11 smoke-first, BM25 fallback |
| "Bigger model than fits" wish | D16 ladder makes the cost explicit: offload = slower, AirLLM = single-digit tok/s, cluster = second machine; ETA screen shows before committing |
| Scope creep (M2 into M1) | M2 isolated to Steps 10â€“11 after the lesson loop works |
| Unverified repos (exo, Obscura) | exo re-verified Step 1 or dropped (corrected: `exo-explore/exo` exists, 0 Windows nodes â€” deferred) |
| Kev (young project, VRAM coexistence, PyPI name collision) | install from source only (`uv sync --extra serve`, never `pip install kev`); Kev unloads when idle to free VRAM for llama-server; graded answers below confidence threshold â†’ "review yourself"; deterministic fallbacks everywhere Kev is optional |

## Verification Standard (every step)

1. Step's own `smoke:*`/test command exits 0.
2. No network calls except configured local `baseUrl` + explicitly fetched pages/files â€” asserted in smoke logs; **zero external font requests**.
3. Commit message `feat(stepN): <name>`; one commit per step, revertable.

## Direct-Mode Workflow (no `gh`)

- Work on `main` with atomic commits per step; optional later: install `gh`, push, convert to PRs.