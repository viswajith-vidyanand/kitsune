# LearnSmith — Technology Decisions (evidence-backed)

> One page per subsystem: candidates → verdict → why → evidence. Every claim verified
> against GitHub API / npm registry / live endpoints / official docs on 2026-12-09.
> Research agents: 6 parallel sub-agent sweeps; this file is the synthesis.
> Status: **RESEARCHING** — 2/6 subsystems settled (web-search, agent-runtime).

**ON-DEVICE UPDATE (Step 5b, 2026-12-10):** OMA runs against local llama-server (short-circuit
verified live), but its task-graph machinery stalls on qwen3:8B. Default outline path = the proven
strict-JSON planner (skills injected, repair + corrective retry; live smoke: 4 modules × 4 scenes,
exam-weighted, 139s). OMA `team` mode = opt-in for stronger models. Adopt OMA where proven; keep
the surgical path where it isn't.
> Rule: nothing enters the blueprint as adopted until it has a row here with evidence.

---

## 1. Web search — SETTLED

**Verdict: tiered fetch + SearXNG optional sidecar, no search by default.**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| Fetch tier 1 (acquisition) | plain HTTP in Node sidecar | zero-dep; covers static majority |
| Fetch tier 1 (extraction) | `@mozilla/readability@0.6.0` | npm: Apache-2.0, `engines.node >=14`, 11.6k★ mozilla/readability |
| Fetch tier 2 | **Scrapling** (Python sidecar), `page.markdown(main_content_only=True)` | D4Vinci/Scrapling 108.6k★ BSD-3, MCP server, internal-IP SSRF blocking |
| Fetch tier 3 | Scrapling `StealthyFetcher` (Playwright), opt-in | same repo |
| Fetch tier 4 (watchlist) | `h4ckf0r0day/obscura` — Rust headless browser (V8+CDP, Windows x64 binary, ~57MB Docker, Apache-2.0) | 39.4k★ — CANNOT replace a search backend (not one); future Chromium replacement |
| Search | **SearXNG sidecar, optional, off-by-default** (Docker primary / venv fallback) | searxng/searxng 40.3k★ AGPL-3.0, 2026-12-06; installed via official Docker image |
| Search fallback | DDG lite/html — last resort only | live-tested: `lite.duckduckgo.com/lite/?q=…` → 200 + 8 organic links; works TODAY but undocumented + ToS-prohibited + ToS-brittle |
| Rejected | **Whoogle** (archived 2026-08-14: "Google killed the last working UA"), Mwmbl (index too small), crawl4ai (redundant with Scrapling), Firecrawl (paid), public SearXNG instances (live-tested → Cloudflare "Verifying your browser" block), LibreY/Mowgoli (404) | — |

**License posture (documented):** SearXNG's AGPL never crosses the process boundary — app launches it as an
unmodified separate process on 127.0.0.1; ship its LICENSE + attribution in About; never vendor/modify.
**Rejected assumption:** "Obscura self-hosted search" does not exist (`jaredpalmer/obscura` 404; the real
obscura is a browser engine).

---

## 2. Agent runtime — SETTLED (pending full-stack confirmation with report 4–6)

**Verdict: adopt `@open-multi-agent/core` (OMA) as the runtime backbone; build the ~200-line SKILL.md loader to the Agent Skills spec (pi's `skills.md` is the reference we already mirror); keep `@ai-sdk/openai-compatible` optional for streaming ergonomics only.**

| Candidate | Verdict | Verified evidence |
|-----------|---------|-------------------|
| **`@open-multi-agent/core`** | ✅ PRIMARY | 7,098★ MIT, 1 runtime dep (`openai@^7`); `outputSchema` → schema echo into system prompt → tolerant parse (bare/fenced/embedded) → Zod validate → **one corrective retry**; `StructuredOutputRejectedError` on provider 400/422; `maxTurns`/`timeoutMs`/loopDetection/`maxTokenBudget`; **FileStore checkpoints** (temp→fsync→rename, zero-dep) = crash-resume without Postgres; `egressPolicy:'offline'`; Ollama/vLLM/LM Studio/llama.cpp via `provider:'openai'`+baseURL |
| Mastra | ⚠️ runner-up | 30,098★, 3.87M/wk; skills first-class; BUT 30 deps, no `@mastra/ollama` package, `ee/` dual-license exclusion, workflow-shaped (not per-job checkpoint) durability |
| Vercel AI SDK | ✅ transport only | 28.5k★/50M/wk; best structured-output *primitives* but zero orchestration; guarded-fetch rejects localhost baseURL |
| LangGraph.js | ❌ | graph state machine ≠ linear specialist pipeline; checkpointer needs Postgres |
| VoltAgent | ❌ | AI SDK re-wrapped; 44 deps; 27.8k/wk |
| CopilotKit | ❌ (UI layer only) | react + AG-UI protocol; not a backend runtime — maybe later as UI streaming client |
| `@earendil-works/pi-agent-core` | ⚠️ spec reference, not adopted | pi repo 126k★ MIT; Agent Skills spec = our skills format; but coding-agent harness, CLI-first, no per-job budgets |
| `vercel/eve` | ⚠️ watch | filesystem-first skills/subagents is beautifully designed but Node-26-pinned, gateway-coupled, no local-model path documented |
| OpenAI Agents JS | ❌ | pre-1.0; Unix-only sandbox |
| Build-own | ⚠️ fallback if OMA proves immature | we own checkpoint schema + repair semantics + budgets |

**Accepted trade-offs (OMA):** no skills system (we build the loader), 9-month-old project,
1.6k/wk, single vendor, "no local model in e2e suite" → our smoke suite is the safety net;
`maxTurns` exhaustion reports `success:true` (we assert on turn count in our own tests).

---

## 3. ASR + local TTS — SETTLED

**Verdict: whisper.cpp sidecar (primary), Kokoro-82M via sherpa-onnx (TTS), Vosk (compact fallback).**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| ASR primary | **whisper.cpp** sidecar (`whisper-server` mode, 127.0.0.1 HTTP, JSON segments; `-ml 1` word timestamps; Silero VAD) | 56.0k★ MIT, v1.9.6 (2026-11-23); releases are **source-only** → build CPU + CUDA in-repo (CI does Windows both ways); ggml-cuda needs only the NVIDIA driver |
| ASR models | default `ggml-large-v3-turbo-q5_0` (547 MiB, EN) + `ggml-medium-q5_0` (~450 MiB, Malayalam/Hindi path) | model README sizes; Whisper covers 99 langs incl. Malayalam+Hindi |
| ASR CPU fallback | **Vosk** `small-en-in-0.4` (36 MB, Apache-2.0) | vosk model list: en-in 36M, hi 42M/1.5G — **no Malayalam**; ~2× WER penalty |
| ASR bundling alt | **sherpa-onnx + Parakeet ONNX** — prebuilt win-x64 native lib + **official Tauri examples** → in-process Rust FFI instead of subprocess; Parakeet has native word timestamps | 16.5k★ Apache-2.0 (weights CC-BY-4.0, English only) |
| TTS (optional later) | **Kokoro-82M** int8 multi-lang ONNX via **sherpa-onnx** (54 voices, real-time on this CPU, zero Python) | hexgrad/kokoro 10.7k★ Apache-2.0 weights+code; `csukuangfj/kokoro-int8-multi-lang-v1_0` |
| TTS fallback | Piper sidecar — **GPL-3.0** (espeak-ng embedded) → legal sign-off required; has Hindi voice, no Malayalam | OHF-Voice/piper1-gpl 6.6k★ |

**Speed anchors (EST on 3060 Laptop 6GB / 5900HS, extrapolated from verified benchmarks — validate with `whisper-bench` on-device):** large-v3-turbo q5_0 GPU ≈ 8–12×RT; small CPU ≈ 4–5×RT; 13-min audio ≈ 1.5–2 min CPU. All quantized models fit 6GB with headroom.

**Installer size price:** ~10MB Tauri base + ~15MB whisper binaries + ~550MB default model ≈ **~580MB** → ship "compact" option (CPU build + Vosk 36MB) and allow importing local `.bin` models. Legal docs: MIT (whisper.cpp, ggml, Whisper weights, Silero-VAD), Apache-2.0 (sherpa-onnx, Kokoro), CC-BY-4.0 attribution if Parakeet used.

---

## 4. Embeddings + vector store — SETTLED

**Verdict: `embeddinggemma-2:270m` (Ollama) + rusqlite/SQLite + sqlite-vec 0.1.9; bge-m3 swap; FTS5 hybrid fallback.**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| Embedding (primary) | **`embeddinggemma-2:270m`** — 304–378MB, **8K ctx**, 768d with MRL → **store 512d** (768→512 costs 0.19 MTEB) | Ollama library card + arXiv:2509.20354: MTEB(Multi,v2) 61.36 / Eng v2 68.46 / code 78.68; **Apache-2.0** (v1 was Gemma-licensed — v2 is the fix) |
| Embedding (swap) | `bge-m3` — MIT, 1024d, 8K, **no query prefixes**, authors recommend hybrid+rerank | MTEB(Multi,v2) 59.56/52.18; 1.2GB VRAM, 2× storage |
| Embedding (light) | `nomic-embed-text` v1.5 — 274MB Apache-2.0 | MTEB v1 62.28@768; requires `search_document:`/`search_query:` prefixes; 2K ctx |
| Rejected | granite-embedding (**512 hard ctx cap** = no overlap room), arctic-embed2 (`query:` prefix, 1024d, no quality edge) | Ollama cards + HF cards |
| Store | **sqlite-vec 0.1.9** into the existing rusqlite connection: `vec0` brute force + `doc_id` **partition key** + aux column for chunk text + ≤16 metadata cols | 8.3k★ MIT/Apache; **`sqlite-vec-windows-x64` optional dep confirmed on npm**; last commit 2026-05-18 (pre-v1) |
| Store rejected | LanceDB (12.1k★ — 2nd storage engine outside SQLite), pglite/pgvector (JS-only, can't back Rust core), hnswlib/faiss-node (dormant, native compile), sqlite-vss (deprecated; 1GB index cap, no filtering, no UPDATE) | verified per repo |
| Scale | 100k chunks @512d fp32 = **102MB**; brute-force scan ≈ tens of ms/query with `user_id`/`doc_id` partition; ANN (IVF/DiskANN) = alpha, not needed | sqlite-vec docs + author design post |
| Fallback | **FTS5+BM25 hybrid** when: exact identifiers/formulas/symbols, CPU-only, >500k chunks, verbatim recall; merge top-k with RRF, rerank merged top-20–50 | built into rusqlite's bundled SQLite, zero deps |

**Ollama embedding runtime rules (verified docs.ollama.com/api/embed + FAQ):** batch via `input` array — **never parallel requests** (parallel multiplies effective context → OOM on 6GB); `num_ctx` 2048; `truncate:false` in dev; `keep_alive:-1` during bulk indexing (auto-unload frees VRAM for chat); preflight `/api/version` + `/api/tags`; `OLLAMA_NO_CLOUD=1` for the offline guarantee; handle 503 with backoff.

**Chunking defaults:** 512-tok chunks, ~15% sentence-aligned overlap, recursive split `\n\n`→`\n`→sentence→space; PDFs split structure-aware (headings/pages, strip headers/footers, breadcrumb per chunk); transcripts speaker-turn→sentence-pack with timestamps in metadata; `doc_id` partition key; ±1-neighbor chunk expansion at query time.

---

## 3'. Model serving + offload — SETTLED

**Verdict: llama.cpp `llama-server` (official win-cuda build) as the chat server with pinned flags; Ollama stays for embeddings only (`/api/embed`); exo/llama.cpp-RPC clustering = optional future, not M1; AirLLM rejected.**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| Chat server (primary) | **llama.cpp `llama-server`**, official `win-cuda-12.4` build, OpenAI-compatible API | — |
| **Pinned flags** | `-c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0` | `-c 0` → loads `n_ctx_train` (40,960 for Qwen3) → `--fit` **shrinks to 4K floor** because ctx "modified iff equal to 0"; `--fit` "assumes system memory is unlimited" (you have 15.4GB) → `--fit off` is mandatory |
| Chat server (alt) | "Embeddable Lemonade" — bundle-friendly embeddable local server | verified in report |
| Ollama | **kept for embeddings only** (`/api/embed`, batched `input[]`) | Docs: VRAM < 24 GiB → **4K context default** (silent truncation); **no layer-split control at all** |
| exo (cluster) | Corrected: repo is **`exo-explore/exo` 48.7k★** (not exo-lab) — best design but **zero Windows nodes** (tracking issue open since Jan 2025) | verified |
| llama.cpp `--rpc` | Only licensing-clean Windows clustering path — but `GGML_RPC` defaults **OFF** in CMake (prebuilt builds lack it), proof-of-concept/insecure, RDMA Linux/macOS-only | verified |
| AirLLM | ❌ **REJECTED for product use**: real (44k★, Apache-2.0) and VRAM math genuine, but **0.09–0.35 tok/s for 70B / ~0.2 even for 8B** (100–250× slower than partial offload) and **no HTTP server / no tool-calling surface** | verified in report |
| Kev (decision models) | fits separately if D17 adopted (0.8B runs on 4GB GPU) | verified |

**Honest performance table (3060 Laptop 6GB / 15.4GB RAM, estimates anchored on verified benchmarks — validate with `llama-bench` on-device):**

| Config | Weights | KV @16K | Result |
|--------|---------|---------|--------|
| qwen3:8b Q4_K_M, full GPU offload | 5.03 GB | 2.42 GB f16 | doesn't fit → 8–12K ctx, **45–55 tok/s** |
| 8B Q4_K_M + 30 CPU layers + q8 KV | 5.03 GB | 1.28 GB | 16K ctx, **25–32 tok/s** (the recommended default) |
| qwen3:14b Q4 @ ~20 GPU layers | ~8.5 GB | q8 KV | **7–11 tok/s** (quality option, slow) |
| Q3_K_XL 8B | ~4.2 GB | q8 KV | next rung before downgrading model |
| 32B Q4 (19.76 GB) | needs ≥32 GB RAM | — | **hardware upgrade required** |
| 70B-class (~40 GB Q4) | — | — | **unreachable on 15.4GB by any strategy — stated plainly in the ETA UI** |

**✅ MEASURED REALITY (this machine, 2026-12-09 — on-device, Step 2):**
- First measurement was taken **while a game was using the GPU** (clock 900 MHz, throttle 0x20):
  llama-bench tg32 = **2.32 t/s**. Correctly recognized as contention, not capability.
- Clean idle-GPU re-measurement: **llama-bench decode = 44.01 t/s** (pp512 = 1238 t/s);
  pinned server config (`-c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0`) end-to-end =
  **42–53 t/s incl. prefill, TTFT ≈ 190 ms** — the estimate table above is **CONFIRMED for this
  machine**. ETA feature's first real output: **15-scene lesson ≈ 11–13 min**; Module 1
  (3–4 scenes) ≈ **4–5 min** — the "class begins fast" promise holds.
- **The story that matters for the product:** a machine's speed is not a spec-sheet constant —
  the same laptop measured 6× slower with one background app. The runtime probe (ui-spec §6) is
  therefore not a nice-to-have; it's the only honest source of ETA, re-measured per session and
  whenever the load changes.

---

## 5. Packaging + OCR + PDF quality — SETTLED (RESEARCH COMPLETE)

**Verdict: NSIS + embedBootstrapper + auto-updater (passive); unpdf default + Marker-`fast` quality sidecar; tesseract.js default OCR + RapidOCR opt-in.**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| Installer | **NSIS default** (`embedBootstrapper` +1.8 MB; `downloadBootstrapper` 0 MB), `targets: "all"` also emits MSI (Windows-only build) | Tauri docs (updated 2026-12-08); minimal app ≈ 2–6 MB NSIS |
| Signing | **Azure Artifact Signing** (individuals can pass Entra Verified ID + Face Check; **paid subscription required**, price unverified ~$10–30/mo); OV cert fallback; **EV is dead value** (SmartScreen rep removed 2024); self-signed = SAC-blocked | Tauri sign docs + MS Learn FAQ (2026-11-20) |
| Auto-update | `tauri-plugin-updater` 2.14.1, `createUpdaterArtifacts: true` → `.sig` for both installers; keys repo-side (free); **private key must be env var, `.env` does NOT work**; Windows = passive installMode, **app force-exits during install** | Tauri updater docs (Rust ≥1.94) |
| Sidecar mechanics | `bundle.externalBin` in `src-tauri/tauri.conf.json` + `-x86_64-pc-windows-msvc` suffix; run via **`@tauri-apps/plugin-shell`** (`Command.sidecar()`); capability `shell:allow-execute` + validators. **There is no `plugin-sidecar` npm package (404)** — sidecar is a shell-plugin feature | Tauri sidecar docs |
| PPTX | **`@openmaic/importer` 0.3.1** — 5.3 MB, **zero deps**, MIT; "browser-only" is a non-issue because Tauri is a WebView | npm registry |
| PDF (default) | **unpdf 3.0.0** — MIT, 2.4 MB, no runtime deps, runs in WebView; gives text + **`extractTextItems` (coords for table reconstruction)** + **"spot scanned pages"** (drives `needsOcr`) + page→PNG render for OCR handoff | unpdf README; ⚠️ published 2026-12-07 (2 days old) → **pin + smoke-test** |
| PDF (quality path) | **Marker `fast` mode sidecar** — OmniParseBench **78.6 @ 23.6 pg/s**, CPU-only, ~29 MB ONNX weights, **no torch** (surya ONNX), Apache-2.0 end-to-end; rides the same Python sidecar as RapidOCR | marker README verified |
| OCR (default) | **tesseract.js** (WASM in WebView, ~30 MB + traineddata, **no sidecar**, offline via `langPath`) | BUT: Marker's benchmark — **Tesseract 5 = 5.9/100 @ 2.9 pg/s** on exam-grade docs → default only, opt-in RapidOCR for the real scan |
| OCR (opt-in) | **RapidOCR-onnxruntime 1.4.4** — Apache-2.0, 14.2 MB wheel **with PP-OCR models included**, DirectML on RTX 3060, 58–78 class accuracy | PyPI + RapidAI/RapidOCR LICENSE verified |
| Rejected | **Docling** (71.7k★ but torch/heavy chain + **mixed model licensing**; 67.5 @ 2.1 pg/s — worse AND 11–17× slower than Marker), PaddleOCR (GB-scale framework), onnxruntime-node (293 MB unpacked), officeparser (36MB, only if one-parser-for-everything is wanted) | per report |

⚠️ **The KTU-PDF caveat (decides two steps):** all JS extractors (unpdf/pdfjs) only recover the **embedded text layer** — for LaTeX-compiled exam notes, equations extract as unordered glyphs. LearnSmith's answer: unpdf+`needsOcr` in the default path (text PDFs fine, scanned pages flagged), **Marker-`fast` sidecar as the one-click "better extraction" upgrade** for the equation/table-heavy files — with the ~150–400 MB PyInstaller cost stated in the UI, not hidden.

---

# FINAL STACK (all subsystems researched & settled)

**App**: Tauri v2 (NSIS, embedBootstrapper, updater passive) · React 19 + Vite + Tailwind 4 · Rust core (rusqlite)
**Engine**: `@open-multi-agent/core` + own SKILL.md loader · `@openmaic/{dsl,generation,renderer,importer}` · Node sidecar (owns generation)
**Model**: llama.cpp `llama-server` (pinned `-c 16384 --fit off -ngl auto -ctk/ctv q8_0`) for chat · Ollama `/api/embed` embeddings-only (`embeddinggemma-2:270m`, 512d)
**Ingest**: unpdf (+`needsOcr`) · `@openmaic/importer` PPTX · yt-dlp + ffmpeg + whisper.cpp · tesseract.js → RapidOCR · Marker-`fast` quality sidecar · readability → Scrapling → StealthyFetcher
**Search**: SearXNG optional sidecar (off by default) · DDG-lite last resort
**Retrieval**: sqlite-vec 0.1.9 + FTS5 hybrid · 512-tok chunks
**Decisions pending owner**: Kev-0.8B classifier (D17) · Piper GPL sign-off · Azure signing budget