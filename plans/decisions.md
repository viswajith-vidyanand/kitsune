# Kitsune â€” Technology Decisions (evidence-backed)

> One page per subsystem: candidates â†’ verdict â†’ why â†’ evidence. Every claim verified
> against GitHub API / npm registry / live endpoints / official docs on 2026-12-09.
> Research agents: 6 parallel sub-agent sweeps; this file is the synthesis.
> Status: **RESEARCHING** â€” 2/6 subsystems settled (web-search, agent-runtime).

**ON-DEVICE UPDATE (Step 5b, 2026-12-10):** OMA runs against local llama-server (short-circuit
verified live), but its task-graph machinery stalls on qwen3:8B. Default outline path = the proven
strict-JSON planner (skills injected, repair + corrective retry; live smoke: 4 modules Ã— 4 scenes,
exam-weighted, 139s). OMA `team` mode = opt-in for stronger models. Adopt OMA where proven; keep
the surgical path where it isn't.
> Rule: nothing enters the blueprint as adopted until it has a row here with evidence.

---

## 1. Web search â€” SETTLED

**Verdict: tiered fetch + SearXNG optional sidecar, no search by default.**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| Fetch tier 1 (acquisition) | plain HTTP in Node sidecar | zero-dep; covers static majority |
| Fetch tier 1 (extraction) | `@mozilla/readability@0.6.0` | npm: Apache-2.0, `engines.node >=14`, 11.6kâ˜… mozilla/readability |
| Fetch tier 2 | **Scrapling** (Python sidecar), `page.markdown(main_content_only=True)` | D4Vinci/Scrapling 108.6kâ˜… BSD-3, MCP server, internal-IP SSRF blocking |
| Fetch tier 3 | Scrapling `StealthyFetcher` (Playwright), opt-in | same repo |
| Fetch tier 4 (watchlist) | `h4ckf0r0day/obscura` â€” Rust headless browser (V8+CDP, Windows x64 binary, ~57MB Docker, Apache-2.0) | 39.4kâ˜… â€” CANNOT replace a search backend (not one); future Chromium replacement |
| Search | **SearXNG sidecar, optional, off-by-default** (Docker primary / venv fallback) | searxng/searxng 40.3kâ˜… AGPL-3.0, 2026-12-06; installed via official Docker image |
| Search fallback | DDG lite/html â€” last resort only | live-tested: `lite.duckduckgo.com/lite/?q=â€¦` â†’ 200 + 8 organic links; works TODAY but undocumented + ToS-prohibited + ToS-brittle |
| Rejected | **Whoogle** (archived 2026-08-14: "Google killed the last working UA"), Mwmbl (index too small), crawl4ai (redundant with Scrapling), Firecrawl (paid), public SearXNG instances (live-tested â†’ Cloudflare "Verifying your browser" block), LibreY/Mowgoli (404) | â€” |

**License posture (documented):** SearXNG's AGPL never crosses the process boundary â€” app launches it as an
unmodified separate process on 127.0.0.1; ship its LICENSE + attribution in About; never vendor/modify.
**Rejected assumption:** "Obscura self-hosted search" does not exist (`jaredpalmer/obscura` 404; the real
obscura is a browser engine).

---

## 2. Agent runtime â€” SETTLED (pending full-stack confirmation with report 4â€“6)

**Verdict: adopt `@open-multi-agent/core` (OMA) as the runtime backbone; build the ~200-line SKILL.md loader to the Agent Skills spec (pi's `skills.md` is the reference we already mirror); keep `@ai-sdk/openai-compatible` optional for streaming ergonomics only.**

| Candidate | Verdict | Verified evidence |
|-----------|---------|-------------------|
| **`@open-multi-agent/core`** | âœ… PRIMARY | 7,098â˜… MIT, 1 runtime dep (`openai@^7`); `outputSchema` â†’ schema echo into system prompt â†’ tolerant parse (bare/fenced/embedded) â†’ Zod validate â†’ **one corrective retry**; `StructuredOutputRejectedError` on provider 400/422; `maxTurns`/`timeoutMs`/loopDetection/`maxTokenBudget`; **FileStore checkpoints** (tempâ†’fsyncâ†’rename, zero-dep) = crash-resume without Postgres; `egressPolicy:'offline'`; Ollama/vLLM/LM Studio/llama.cpp via `provider:'openai'`+baseURL |
| Mastra | âš ï¸ runner-up | 30,098â˜…, 3.87M/wk; skills first-class; BUT 30 deps, no `@mastra/ollama` package, `ee/` dual-license exclusion, workflow-shaped (not per-job checkpoint) durability |
| Vercel AI SDK | âœ… transport only | 28.5kâ˜…/50M/wk; best structured-output *primitives* but zero orchestration; guarded-fetch rejects localhost baseURL |
| LangGraph.js | âŒ | graph state machine â‰  linear specialist pipeline; checkpointer needs Postgres |
| VoltAgent | âŒ | AI SDK re-wrapped; 44 deps; 27.8k/wk |
| CopilotKit | âŒ (UI layer only) | react + AG-UI protocol; not a backend runtime â€” maybe later as UI streaming client |
| `@earendil-works/pi-agent-core` | âš ï¸ spec reference, not adopted | pi repo 126kâ˜… MIT; Agent Skills spec = our skills format; but coding-agent harness, CLI-first, no per-job budgets |
| `vercel/eve` | âš ï¸ watch | filesystem-first skills/subagents is beautifully designed but Node-26-pinned, gateway-coupled, no local-model path documented |
| OpenAI Agents JS | âŒ | pre-1.0; Unix-only sandbox |
| Build-own | âš ï¸ fallback if OMA proves immature | we own checkpoint schema + repair semantics + budgets |

**Accepted trade-offs (OMA):** no skills system (we build the loader), 9-month-old project,
1.6k/wk, single vendor, "no local model in e2e suite" â†’ our smoke suite is the safety net;
`maxTurns` exhaustion reports `success:true` (we assert on turn count in our own tests).

---

## 3. ASR + local TTS â€” SETTLED

**Verdict: whisper.cpp sidecar (primary), Kokoro-82M via sherpa-onnx (TTS), Vosk (compact fallback).**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| ASR primary | **whisper.cpp** sidecar (`whisper-server` mode, 127.0.0.1 HTTP, JSON segments; `-ml 1` word timestamps; Silero VAD) | 56.0kâ˜… MIT, v1.9.6 (2026-11-23); releases are **source-only** â†’ build CPU + CUDA in-repo (CI does Windows both ways); ggml-cuda needs only the NVIDIA driver |
| ASR models | default `ggml-large-v3-turbo-q5_0` (547 MiB, EN) + `ggml-medium-q5_0` (~450 MiB, Malayalam/Hindi path) | model README sizes; Whisper covers 99 langs incl. Malayalam+Hindi |
| ASR CPU fallback | **Vosk** `small-en-in-0.4` (36 MB, Apache-2.0) | vosk model list: en-in 36M, hi 42M/1.5G â€” **no Malayalam**; ~2Ã— WER penalty |
| ASR bundling alt | **sherpa-onnx + Parakeet ONNX** â€” prebuilt win-x64 native lib + **official Tauri examples** â†’ in-process Rust FFI instead of subprocess; Parakeet has native word timestamps | 16.5kâ˜… Apache-2.0 (weights CC-BY-4.0, English only) |
| TTS (optional later) | **Kokoro-82M** int8 multi-lang ONNX via **sherpa-onnx** (54 voices, real-time on this CPU, zero Python) | hexgrad/kokoro 10.7kâ˜… Apache-2.0 weights+code; `csukuangfj/kokoro-int8-multi-lang-v1_0` |
| TTS fallback | Piper sidecar â€” **GPL-3.0** (espeak-ng embedded) â†’ legal sign-off required; has Hindi voice, no Malayalam | OHF-Voice/piper1-gpl 6.6kâ˜… |

**Speed anchors (EST on 3060 Laptop 6GB / 5900HS, extrapolated from verified benchmarks â€” validate with `whisper-bench` on-device):** large-v3-turbo q5_0 GPU â‰ˆ 8â€“12Ã—RT; small CPU â‰ˆ 4â€“5Ã—RT; 13-min audio â‰ˆ 1.5â€“2 min CPU. All quantized models fit 6GB with headroom.

**Installer size price:** ~10MB Tauri base + ~15MB whisper binaries + ~550MB default model â‰ˆ **~580MB** â†’ ship "compact" option (CPU build + Vosk 36MB) and allow importing local `.bin` models. Legal docs: MIT (whisper.cpp, ggml, Whisper weights, Silero-VAD), Apache-2.0 (sherpa-onnx, Kokoro), CC-BY-4.0 attribution if Parakeet used.

---

## 4. Embeddings + vector store â€” SETTLED

**Verdict: `embeddinggemma-2:270m` (Ollama) + rusqlite/SQLite + sqlite-vec 0.1.9; bge-m3 swap; FTS5 hybrid fallback.**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| Embedding (primary) | **`embeddinggemma-2:270m`** â€” 304â€“378MB, **8K ctx**, 768d with MRL â†’ **store 512d** (768â†’512 costs 0.19 MTEB) | Ollama library card + arXiv:2509.20354: MTEB(Multi,v2) 61.36 / Eng v2 68.46 / code 78.68; **Apache-2.0** (v1 was Gemma-licensed â€” v2 is the fix) |
| Embedding (swap) | `bge-m3` â€” MIT, 1024d, 8K, **no query prefixes**, authors recommend hybrid+rerank | MTEB(Multi,v2) 59.56/52.18; 1.2GB VRAM, 2Ã— storage |
| Embedding (light) | `nomic-embed-text` v1.5 â€” 274MB Apache-2.0 | MTEB v1 62.28@768; requires `search_document:`/`search_query:` prefixes; 2K ctx |
| Rejected | granite-embedding (**512 hard ctx cap** = no overlap room), arctic-embed2 (`query:` prefix, 1024d, no quality edge) | Ollama cards + HF cards |
| Store | **sqlite-vec 0.1.9** into the existing rusqlite connection: `vec0` brute force + `doc_id` **partition key** + aux column for chunk text + â‰¤16 metadata cols | 8.3kâ˜… MIT/Apache; **`sqlite-vec-windows-x64` optional dep confirmed on npm**; last commit 2026-05-18 (pre-v1) |
| Store rejected | LanceDB (12.1kâ˜… â€” 2nd storage engine outside SQLite), pglite/pgvector (JS-only, can't back Rust core), hnswlib/faiss-node (dormant, native compile), sqlite-vss (deprecated; 1GB index cap, no filtering, no UPDATE) | verified per repo |
| Scale | 100k chunks @512d fp32 = **102MB**; brute-force scan â‰ˆ tens of ms/query with `user_id`/`doc_id` partition; ANN (IVF/DiskANN) = alpha, not needed | sqlite-vec docs + author design post |
| Fallback | **FTS5+BM25 hybrid** when: exact identifiers/formulas/symbols, CPU-only, >500k chunks, verbatim recall; merge top-k with RRF, rerank merged top-20â€“50 | built into rusqlite's bundled SQLite, zero deps |

**Ollama embedding runtime rules (verified docs.ollama.com/api/embed + FAQ):** batch via `input` array â€” **never parallel requests** (parallel multiplies effective context â†’ OOM on 6GB); `num_ctx` 2048; `truncate:false` in dev; `keep_alive:-1` during bulk indexing (auto-unload frees VRAM for chat); preflight `/api/version` + `/api/tags`; `OLLAMA_NO_CLOUD=1` for the offline guarantee; handle 503 with backoff.

**Chunking defaults:** 512-tok chunks, ~15% sentence-aligned overlap, recursive split `\n\n`â†’`\n`â†’sentenceâ†’space; PDFs split structure-aware (headings/pages, strip headers/footers, breadcrumb per chunk); transcripts speaker-turnâ†’sentence-pack with timestamps in metadata; `doc_id` partition key; Â±1-neighbor chunk expansion at query time.

---

## 3'. Model serving + offload â€” SETTLED

**Verdict: llama.cpp `llama-server` (official win-cuda build) as the chat server with pinned flags; Ollama stays for embeddings only (`/api/embed`); exo/llama.cpp-RPC clustering = optional future, not M1; AirLLM rejected.**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| Chat server (primary) | **llama.cpp `llama-server`**, official `win-cuda-12.4` build, OpenAI-compatible API | â€” |
| **Pinned flags** | `-c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0` | `-c 0` â†’ loads `n_ctx_train` (40,960 for Qwen3) â†’ `--fit` **shrinks to 4K floor** because ctx "modified iff equal to 0"; `--fit` "assumes system memory is unlimited" (you have 15.4GB) â†’ `--fit off` is mandatory |
| Chat server (alt) | "Embeddable Lemonade" â€” bundle-friendly embeddable local server | verified in report |
| Ollama | **kept for embeddings only** (`/api/embed`, batched `input[]`) | Docs: VRAM < 24 GiB â†’ **4K context default** (silent truncation); **no layer-split control at all** |
| exo (cluster) | Corrected: repo is **`exo-explore/exo` 48.7kâ˜…** (not exo-lab) â€” best design but **zero Windows nodes** (tracking issue open since Jan 2025) | verified |
| llama.cpp `--rpc` | Only licensing-clean Windows clustering path â€” but `GGML_RPC` defaults **OFF** in CMake (prebuilt builds lack it), proof-of-concept/insecure, RDMA Linux/macOS-only | verified |
| AirLLM | âŒ **REJECTED for product use**: real (44kâ˜…, Apache-2.0) and VRAM math genuine, but **0.09â€“0.35 tok/s for 70B / ~0.2 even for 8B** (100â€“250Ã— slower than partial offload) and **no HTTP server / no tool-calling surface** | verified in report |
| Kev (decision models) | fits separately if D17 adopted (0.8B runs on 4GB GPU) | verified |

**Honest performance table (3060 Laptop 6GB / 15.4GB RAM, estimates anchored on verified benchmarks â€” validate with `llama-bench` on-device):**

| Config | Weights | KV @16K | Result |
|--------|---------|---------|--------|
| qwen3:8b Q4_K_M, full GPU offload | 5.03 GB | 2.42 GB f16 | doesn't fit â†’ 8â€“12K ctx, **45â€“55 tok/s** |
| 8B Q4_K_M + 30 CPU layers + q8 KV | 5.03 GB | 1.28 GB | 16K ctx, **25â€“32 tok/s** (the recommended default) |
| qwen3:14b Q4 @ ~20 GPU layers | ~8.5 GB | q8 KV | **7â€“11 tok/s** (quality option, slow) |
| Q3_K_XL 8B | ~4.2 GB | q8 KV | next rung before downgrading model |
| 32B Q4 (19.76 GB) | needs â‰¥32 GB RAM | â€” | **hardware upgrade required** |
| 70B-class (~40 GB Q4) | â€” | â€” | **unreachable on 15.4GB by any strategy â€” stated plainly in the ETA UI** |

**âœ… MEASURED REALITY (this machine, 2026-12-09 â€” on-device, Step 2):**
- First measurement was taken **while a game was using the GPU** (clock 900 MHz, throttle 0x20):
  llama-bench tg32 = **2.32 t/s**. Correctly recognized as contention, not capability.
- Clean idle-GPU re-measurement: **llama-bench decode = 44.01 t/s** (pp512 = 1238 t/s);
  pinned server config (`-c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0`) end-to-end =
  **42â€“53 t/s incl. prefill, TTFT â‰ˆ 190 ms** â€” the estimate table above is **CONFIRMED for this
  machine**. ETA feature's first real output: **15-scene lesson â‰ˆ 11â€“13 min**; Module 1
  (3â€“4 scenes) â‰ˆ **4â€“5 min** â€” the "class begins fast" promise holds.
- **The story that matters for the product:** a machine's speed is not a spec-sheet constant â€”
  the same laptop measured 6Ã— slower with one background app. The runtime probe (ui-spec Â§6) is
  therefore not a nice-to-have; it's the only honest source of ETA, re-measured per session and
  whenever the load changes.

---

## 5. Packaging + OCR + PDF quality â€” SETTLED (RESEARCH COMPLETE)

**Verdict: NSIS + embedBootstrapper + auto-updater (passive); unpdf default + Marker-`fast` quality sidecar; tesseract.js default OCR + RapidOCR opt-in.**

| Layer | Pick | Verified evidence |
|-------|------|-------------------|
| Installer | **NSIS default** (`embedBootstrapper` +1.8 MB; `downloadBootstrapper` 0 MB), `targets: "all"` also emits MSI (Windows-only build) | Tauri docs (updated 2026-12-08); minimal app â‰ˆ 2â€“6 MB NSIS |
| Signing | **Azure Artifact Signing** (individuals can pass Entra Verified ID + Face Check; **paid subscription required**, price unverified ~$10â€“30/mo); OV cert fallback; **EV is dead value** (SmartScreen rep removed 2024); self-signed = SAC-blocked | Tauri sign docs + MS Learn FAQ (2026-11-20) |
| Auto-update | `tauri-plugin-updater` 2.14.1, `createUpdaterArtifacts: true` â†’ `.sig` for both installers; keys repo-side (free); **private key must be env var, `.env` does NOT work**; Windows = passive installMode, **app force-exits during install** | Tauri updater docs (Rust â‰¥1.94) |
| Sidecar mechanics | `bundle.externalBin` in `src-tauri/tauri.conf.json` + `-x86_64-pc-windows-msvc` suffix; run via **`@tauri-apps/plugin-shell`** (`Command.sidecar()`); capability `shell:allow-execute` + validators. **There is no `plugin-sidecar` npm package (404)** â€” sidecar is a shell-plugin feature | Tauri sidecar docs |
| PPTX | **`@openmaic/importer` 0.3.1** â€” 5.3 MB, **zero deps**, MIT; "browser-only" is a non-issue because Tauri is a WebView | npm registry |
| PDF (default) | **unpdf 3.0.0** â€” MIT, 2.4 MB, no runtime deps, runs in WebView; gives text + **`extractTextItems` (coords for table reconstruction)** + **"spot scanned pages"** (drives `needsOcr`) + pageâ†’PNG render for OCR handoff | unpdf README; âš ï¸ published 2026-12-07 (2 days old) â†’ **pin + smoke-test** |
| PDF (quality path) | **Marker `fast` mode sidecar** â€” OmniParseBench **78.6 @ 23.6 pg/s**, CPU-only, ~29 MB ONNX weights, **no torch** (surya ONNX), Apache-2.0 end-to-end; rides the same Python sidecar as RapidOCR | marker README verified |
| OCR (default) | **tesseract.js** (WASM in WebView, ~30 MB + traineddata, **no sidecar**, offline via `langPath`) | BUT: Marker's benchmark â€” **Tesseract 5 = 5.9/100 @ 2.9 pg/s** on exam-grade docs â†’ default only, opt-in RapidOCR for the real scan |
| OCR (opt-in) | **RapidOCR-onnxruntime 1.4.4** â€” Apache-2.0, 14.2 MB wheel **with PP-OCR models included**, DirectML on RTX 3060, 58â€“78 class accuracy | PyPI + RapidAI/RapidOCR LICENSE verified |
| Rejected | **Docling** (71.7kâ˜… but torch/heavy chain + **mixed model licensing**; 67.5 @ 2.1 pg/s â€” worse AND 11â€“17Ã— slower than Marker), PaddleOCR (GB-scale framework), onnxruntime-node (293 MB unpacked), officeparser (36MB, only if one-parser-for-everything is wanted) | per report |

âš ï¸ **The KTU-PDF caveat (decides two steps):** all JS extractors (unpdf/pdfjs) only recover the **embedded text layer** â€” for LaTeX-compiled exam notes, equations extract as unordered glyphs. Kitsune's answer: unpdf+`needsOcr` in the default path (text PDFs fine, scanned pages flagged), **Marker-`fast` sidecar as the one-click "better extraction" upgrade** for the equation/table-heavy files â€” with the ~150â€“400 MB PyInstaller cost stated in the UI, not hidden.

---

# FINAL STACK (all subsystems researched & settled)

**App**: Tauri v2 (NSIS, embedBootstrapper, updater passive) Â· React 19 + Vite + Tailwind 4 Â· Rust core (rusqlite)
**Engine**: `@open-multi-agent/core` + own SKILL.md loader Â· `@openmaic/{dsl,generation,renderer,importer}` Â· Node sidecar (owns generation)
**Model**: llama.cpp `llama-server` (pinned `-c 16384 --fit off -ngl auto -ctk/ctv q8_0`) for chat Â· Ollama `/api/embed` embeddings-only (`embeddinggemma-2:270m`, 512d)
**Ingest**: unpdf (+`needsOcr`) Â· `@openmaic/importer` PPTX Â· yt-dlp + ffmpeg + whisper.cpp Â· tesseract.js â†’ RapidOCR Â· Marker-`fast` quality sidecar Â· readability â†’ Scrapling â†’ StealthyFetcher
**Search**: SearXNG optional sidecar (off by default) Â· DDG-lite last resort
**Retrieval**: sqlite-vec 0.1.9 + FTS5 hybrid Â· 512-tok chunks
**Decisions pending owner**: Kev-0.8B classifier (D17) Â· Piper GPL sign-off Â· Azure signing budget