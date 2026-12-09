# Step 1 — Toolchain bring-up (runbook)

Everything LearnSmith needs on the user's machine. Downloads land in
`apps/desktop/binaries/` (gitignored). The app never downloads at runtime — this
script is the one-time setup, plus the in-app onboarding (Phase 0) re-checks it.

## 0. Prerequisites (one-time, human-run)

```powershell
winget install --id Git.Git -e                     # if missing
winget install --id astral-sh.uv -e                # Kev + venv manager
winget install --id Ollama.Ollama -e               # embeddings server
# Python 3.12 for the Scrapling venv:
winget install --id Python.Python.3.12 -e
# cmake is required for the whisper.cpp source build:
winget install --id Kitware.CMake -e
```

## 1. The script

```powershell
node scripts/fetch-sidecars.mjs --list              # what exists, what's installed
node scripts/fetch-sidecars.mjs --tool exo-check   # free, settles the cluster question
node scripts/fetch-sidecars.mjs --tool llama-cpp,whisper,whisper-models,yt-dlp,ffmpeg
node scripts/fetch-sidecars.mjs --tool kev,scrapling,ollama
node scripts/fetch-sidecars.mjs --all               # everything (~5.5 GB total)
```

Re-run any time; installed tools are skipped.

## 2. What each tool is for (and why this pick)

| Tool | Role in LearnSmith | Verified pick (decisions.md §3') |
|---|---|---|
| **llama.cpp `llama-server`** | the chat model server | official win-cuda-12.4 build. Ollama is **embeddings-only**: its defaults cap context at 4K under small VRAM and it has no layer-split control |
| **whisper.cpp** | YouTube/video/audio → transcripts | MIT, single EXE, word timestamps, server mode. Releases are source-only → the script builds the CPU target (CUDA build needs the CUDA toolkit; add `-DGGML_CUDA=1` in `tools/whisper.cpp-src/build` yourself if you want it) |
| **whisper models** | `large-v3-turbo-q5_0` (547 MB, English), `medium-q5_0` (~450 MB, Malayalam/Hindi), `silero-v6.2.0` VAD | KTU/India language coverage |
| **yt-dlp** | YouTube metadata + audio | the de-facto tool; pinned to GitHub latest |
| **ffmpeg (LGPL build)** | audio extraction | **BtbN LGPL build — NOT the GPL "essentials" build** (D9 license pin) |
| **Ollama** | `/api/embed` embeddings only (`embeddinggemma-2:270m`, `nomic-embed-text`; `qwen3:8b` as chat fallback) | verified in research §4 |
| **Kev-0.8B** | calibrated quiz grading + orchestrator routing (D17) | **never `pip install kev`** — a different package owns that name on PyPI; source install only |
| **Scrapling** | tier-2 web fetch (JS/Cloudflare pages) | BSD-3; browser engine optional |
| **(optional) AirLLM** | — | **REJECTED for product use** (0.09–0.35 tok/s, no HTTP/tool-calling) — kept out on purpose |

## 3. The pinned server flags (the ones that matter)

```powershell
# chat server — llama.cpp. NEVER rely on defaults: `-c 0` loads Qwen3's 40,960-token
# n_ctx_train and --fit then shrinks it to its 4K floor; --fit also assumes unlimited RAM.
tools\llama-server.exe -m models\qwen3-8b-q4_k_m.gguf `
  -c 16384 --fit off -ngl auto -ctk q8_0 -ctv q8_0 `
  --host 127.0.0.1 --port 8080
```

- `-c 16384 --fit off` — the context is exactly what you set; no silent shrink.
- `-ctk q8_0 -ctv q8_0` — 8-bit KV cache: 16K ctx fits 6 GB VRAM with room to spare.
- `-ngl auto` — offload every layer the GPU holds; the rest runs on CPU (≈25–32 tok/s on this machine).
- File size reality: `qwen3:8b` Q4_K_M ≈ 5.0 GB; `qwen3:14b` Q4 ≈ 8.5 GB.

```powershell
# embeddings server — Ollama
setx OLLAMA_CONTEXT_LENGTH 16384     # environment variable, then restart Ollama
ollama pull embeddinggemma-2:270m
ollama pull qwen3:8b
```

```powershell
# whisper server mode (used by the app; manual check)
tools\whisper.cpp-src\build\bin\whisper-server.exe -m tools\models\ggml-large-v3-turbo-q5_0.bin --port 8090
```

```powershell
# Kev server (port 8009; loads Kev-0.8B on first run)
cd tools\kev
uv run --extra serve python -m kev.serve --run jaredpalmer/kev-0.8b --port 8009
```

## 4. Expected footprint

| Piece | Size |
|---|---|
| llama.cpp + server | ~0.3 GB |
| whisper.cpp + models | ~1.1 GB |
| yt-dlp + ffmpeg(LGPL) | ~0.1 GB |
| Kev-0.8B venv + weights | ~1.6 GB |
| Scrapling venv (+browser optional) | ~0.6–2 GB |
| qwen3:8b GGUF (chat) | ~5.0 GB |
| **total** | **≈ 9–11 GB on disk** (haul it once, free forever) |

## 5. Measured reality on THIS machine (2026-12-09, Step 2)

> The research estimated 25–32 tok/s for an 8B Q4 on this laptop's GPU. On-device
> measurement says otherwise — the ETA feature exists so the app never makes this
> mistake again.

- `nvidia-smi`: **900 MHz SM clock** (max 2100), **88°C**, throttle reason 0x20
  (SW thermal slowdown), P0. The RTX 3060 Laptop thermally caps under sustained load.
- `llama-bench` (qwen3-8b-q4_k_m, CUDA, ngl 99): **prompt 20.6 t/s · decode 2.32 t/s**.
- Context (4K–16K) and KV type (f16 vs q8) do **not** change decode — the GPU clock is the wall.
- Consequence: an 8B lesson of 15 scenes ≈ **4+ hours**. Correct, but not usable.

**What this means for the default stack on this machine:**
- Default chat model: **qwen3:4b Q4_K_M** (measured next; expected ~2× the 8B decode) — quality
  still fine for strict-JSON lesson generation with the repair loop.
- 8B stays as "quality mode" — the ETA screen prices it before you commit.
- Cloud model (BYO key, e.g. NVIDIA NIM) is the opt-in speed tier: the engine's model baseUrl is
  the only thing that changes (config.ts) — local-first stays the default.
- `qwen3:8b` stays in `apps/desktop/binaries/tools/models/` for A/B and quality checks.

## 6. Verification (Step 1 exit criteria)

```powershell
node scripts/fetch-sidecars.mjs --list        # every tool shows ✓ installed
tools\llama-server.exe --version
tools\yt-dlp.exe --version
tools\ffmpeg\bin\ffmpeg.exe -version
curl http://127.0.0.1:11434/api/show          # Ollama: context_length = 16384
python -c "import scrapling; print(scrapling.__version__)"   # via tools\venv
```

`THIRD_PARTY_LICENSES.md` (repo root) records license + source-offer per tool;
update it whenever a pin changes here.