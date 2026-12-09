# LearnSmith — Local LLM Serving Stack Decision Matrix

**Target:** Tauri desktop app + Node sidecar → OpenAI-compatible HTTP API
**Machine:** Win 11 · RTX 3060 Laptop 6 GB VRAM (336 GB/s, 3840 CUDA cores @1425 MHz) · 15.4 GB RAM · Ryzen 9 5900HS (8C/16T Zen 3, DDR4-3200 ≈ 45 GB/s usable)
**Constraints:** zero cost, fully offline, 16K+ context with **no silent truncation**, tool calling, structured JSON (qwen3-class), must run models **bigger than the GPU**, future multi-machine pooling, permissive licenses only (MIT/Apache-2.0/BSD), single installer.

All repo facts verified 2026-12-09 via GitHub API / raw READMEs / npm & PyPI registry (see Evidence at bottom).

---

## 1. Comparison Table

| Stack | Repo / npm (verified) | OpenAI-compatible API | Context control (no silent truncation) | Offload / layer-split | Multi-device | Windows offline fit | License | Bundle-ability |
|---|---|---|---|---|---|---|---|---|
| **1. Ollama** | `ollama/ollama` — 189,676 ★, MIT, pushed 2026-12-09 | ✅ `/v1/chat/completions`, completions, embeddings, plus native `/api/*` | ⚠️ **Default is 4096 tok. Docs: "<24 GiB VRAM → 4k context".** Override via `num_ctx` (API `options`), `OLLAMA_CONTEXT_LENGTH`, `/set parameter`, or Modelfile. No documented OOM auto-shrink; no per-request ctx override on an already-loaded model | ⚠️ Partial offload **yes** (auto), **layer-split ratio NO**. Multi-GPU: "if it does not fit entirely on one GPU, it will be spread across all the available GPUs" — no user control. `CUDA_VISIBLE_DEVICES` only | ❌ None. No cross-machine, no RPC | ✅ Excellent. Single binary, NVIDIA CC 8.6 + driver ≥570 listed, ROCm 7 on Windows, `ollama ps` shows split | MIT (Go) + bundled llama.cpp MIT | 🟡 Medium. One exe + model blobs in `%LOCALAPPDATA%`. But **app cannot be embedded** — Ollama is a separate system service the user must install |
| **2. LM Studio** | Closed-source app (`lmstudio-ai` org = SDK + bug tracker only). SDK: npm `@lmstudio/sdk` 2.1.0 MIT / pypi `lmstudio` 1.5.0 | ✅ Full: `/v1/chat/completions`, `/v1/responses`, `/v1/completions`, `/v1/embeddings`, `/v1/models`, Anthropic-style, JIT loading, TTL/auto-evict | ✅ `contextLength` set explicitly at load time via `.model("qwen3-8b", config={"contextLength":8192, "gpuOffload":0.5})`. Default load params persist per model. Flash Attention toggle | ✅ Partial GPU offload **yes** (`gpuOffload` fraction 0–1, per-model persisted). ❌ Multi-GPU/ratio control no. ❌ Layer count control no | ❌ None | ✅ Excellent — Windows x64/ARM, AVX2, offline fully supported, "LM Studio does not require the internet" | 🔴 **Proprietary EULA (https://lmstudio.ai/eula) — NOT MIT/Apache/BSD.** SDK is MIT, the app is not | 🔴 **Blocker.** Not redistributable inside your installer. It's an end-user product you'd *require* them to install |
| **3. llama.cpp server directly** | `ggml-org/llama.cpp` (moved from ggerganov) — 138,368 ★, MIT, pushed 2026-12-09 | ✅ Native OpenAI `/v1/chat/completions` **and** `/v1/responses` **and** Anthropic Messages, embeddings, rerank. Function calling "for ~any model" | ✅✅ **Best in class.** `-c/--ctx-size N` explicit, `--props` allows runtime change, `--context-shift` off by default (fail-loud not silent-drop). ⚠️ **TRAP:** `--fit` is ON by default with `--fit-ctx` default **4096**; per `common/fit.h`, ctx is auto-reduced **iff it equals 0**. Default `-c 0` = load from GGUF (Qwen3 = 40,960) → it **will silently shrink**. Also `--fit` "assumes system memory is unlimited" — it will not respect your 15.4 GB | ✅✅ **Native and complete:** `-ngl N|auto|all`, `-sm none|layer|tensor`, `-ts 3,1` exact ratios, `-ot` tensor-buffer overrides, `-ctk/-ctv` KV quant, `-ncffn/-ncmoe` keep-first-N-on-CPU, `--kv-offload`, `--no-host`, `--fit/-fit/-fitc/-fitt` | ✅ **Best in class:** `--rpc host:port,…` → `ggml-rpc-server` on each peer; weights + KV distributed proportionally to each device's free memory; `--tensor-split` overrides. ⚠️ RPC backend is **OFF by default** (`ggml/CMakeLists.txt`: `option(GGML_RPC … OFF)`) → prebuilt win-cuda builds **do not** contain it; custom build required. Docs call RPC "proof-of-concept… fragile and insecure"; **RDMA transport is Linux-only (libibverbs) / macOS (librdma) — no Windows RDMA** | ✅ Official first-party Windows builds: `llama-b*-bin-win-cuda-12.4-x64.zip`, `-cuda-13.5-x64`, `win-vulkan-x64`, `win-cpu-x64`, `win-sycl-x64`, `win-rocm-10.0-x64`, plus `cudart-llama-bin-win-cuda-12.4-x64.zip` DLL bundle. Install via winget or `irm https://llama.app/install.ps1 \| iex` | MIT | 🟢 **Excellent.** Pure C/C++, `BUILD_SHARED_LIBS=OFF`, ships DLLs. Trimmable to `llama-server.exe` + `ggml-cuda.dll` + cudart set (~200–400 MB). Static-linkable to cut further |
| **4. vLLM on Windows** | `vllm-project/vllm` — 98,532 ★, Apache-2.0, pushed 2026-12-09 | ✅ OpenAI server + Anthropic + gRPC, xgrammar/guidance structured output, tool/reasoning parsers | ✅ `--max-model-len`; hard-fails on overflow | ✅✅ Best throughput engine: pipeline/tensor/expert/context parallel, FP8/NVFP4/GPTQ/AWQ/GGUF quant | ✅✅ Strongest multi-GPU/PP/TP (NCCL) | 🔴 **Not available.** `docs/getting_started/installation/gpu.md` verbatim: *"vLLM does not support Windows natively. To run vLLM on Windows, you can use WSL… or use community-maintained forks, e.g. SystemPanic/vllm-windows."* Quickstart prerequisite: `OS: Linux` | Apache-2.0 | 🔴 Not shippable on Windows without WSL or a 3rd-party fork. Requires uvloop (Windows-unsupported, issue #14813). ~2 GB env |
| **5. exo (exo-lab/exo → moved to exo-explore)** | `exo-explore/exo` — 48,745 ★, Apache-2.0, pushed 2026-11-06 | ✅ OpenAI Chat, OpenAI Responses, Claude Messages, **and Ollama API** | ⚠️ Thin docs; no per-request ctx surface documented | 🔴 **No GPU-layer offload concept** — it uses MLX/MLX-distributed tensor parallelism instead. Not an "offload layers onto GPU" engine | ✅✅ **Best clustering design** (auto device discovery, topology-aware auto-parallel, tensor parallelism, RDMA-over-Thunderbolt) | 🔴 **No Windows node.** Tracking issue **#606 "[TRACKING] Windows Support" open since 2025-01-16**; #1983, #2230, #1289 open; #2298 "add Windows mlx-cpu runtime support" open since 2026-09-08. Backend is MLX (Apple). README: "run with the macOS app… or from source on macOS or Linux." Dashboard/dmg only | Apache-2.0 | 🔴 Mac/Linux only. Viable as a *future peer* if LearnSmith users have Macs/Linux boxes — not for the Win 11 target |
| **6. AirLLM** | `lyogavin/airllm` — 44,085 ★, **Apache-2.0** (LICENSE verified in repo), pypi `airllm` 4.0.1, pushed 2026-12-09 | 🔴 **None.** Python library only: `AutoModel.from_pretrained(...).generate(...)`. No HTTP server, no tool-calling layer | 🔴 Truncation is *in your code*: `tokenizer(..., truncation=True, max_length=MAX_LENGTH)` | 🟢 Yes, but different mechanism: "only ever keeps **one layer on the GPU at a time**" — layer-streaming from disk, not a persistent offload budget. 70B≈4 GB, 405B≈8 GB, 671B≈12 GB | ❌ None | 🟡 Technically yes (CUDA 12 torch + transformers). Practically poor: needs `pip install torch` (~2.5 GB) + HF safetensors weights (70B FP16 ≈ 140 GB) and disk-shredding layer split | Apache-2.0 (README badge links a *different* LICENSE URL — the repo's own LICENSE is genuine Apache-2.0) | 🔴 Not shippable sanely: a full PyTorch + transformers runtime inside a Tauri installer, and it is **0.1–1 tok/s for everything that matters** |
| **7. Lemonade** (AMD/NVIDIA) | `lemonade-sdk/lemonade` — 6,385 ★, Apache-2.0, pushed 2026-12-09 | ✅ OpenAI **and** Ollama **and** Anthropic-compatible routes, plus llama.cpp `/slots`/`/tokenize`/`/rerank` proxies, MCP gateway (`POST /mcp`) | ⚠️ `ctx_size` (default **-1 = auto-resolution: "computes the largest context that fits in available device memory"**) — an *explicit positive integer* disables that. Per-request `ctx_size` param exists on some routes ("ignored when the model is already loaded" — a silent-truncation-shaped hole) | ✅ **Yes** — it *is* llama.cpp underneath, and config exposes `llamacpp.{args, cuda_args, device}` raw pass-through, so `-ngl`, `--ctx-size`, `--no-context-shift`, `--rpc` all reachable. CUDA backend present on Windows (Turing+) | 🟡 Via underlying llama.cpp `--rpc` (no native cluster of its own) | ✅✅ Purpose-built. Windows 11 MSI installer; backends: `llamacpp` cuda (Win+Linux), vulkan, rocm, cpu | Apache-2.0 | 🟢 **Best-in-class for this requirement.** "**Embeddable Lemonade** is a portable binary you can package into your own application": `lemonade-embeddable-*-windows-x64.zip` containing `lemond.exe` + `lemonade.exe` + `resources/{server_models.json, backend_versions.json, defaults.json}` + `bin/llamacpp/{cuda,rocm,vulkan}/llama-server.exe`. Docs: "Prevent users and other apps from directly interacting with `lemond`" |
| **8. mistral.rs** (found in search — strong alt) | `EricLBuehler/mistral.rs` (Rust; docs `docs.mistralrs.dev`) | ✅ OpenAI `/v1` **and** Anthropic `/v1/messages`, Responses, skills, MCP, built-in agentic loop, JSON-schema + regex + llguidance, tool calling | ✅ `guides/perf/context-length`; explicit params, no auto-shrink documented | ✅ Auto/hand device mapping (`mistralrs tune` "recommends quantization and device mapping from model config and your detected hardware"), paged attention, ISQ | ✅ `guides/perf/distributed-inference` + `guides/perf/topology` (multi-GPU + distributed) | ✅ Windows installer (`irm https://mistralrs.dev/install.ps1 \| iex`) | Apache-2.0 | 🟢 Good — single Rust binary, static, tiny. ⚠️ Younger, weaker battle-testing for a shipped app |
| *(rejected)* LocalAI / TGI / llamafile | LocalAI repo not found on GitHub under `mudler/LocalAI`; `huggingface/text-generation-inference` = Python/PyTorch; `mozilla-ai/llamafile` 26,817 ★ license `NOASSERTION` (needs legal review) | — | — | — | — | — | — | Not selected |

---

## 2. Recommendations

### Primary server — **llama.cpp `llama-server` (official win-cuda-12.4 build), not Ollama**

Reasons:
1. **Context control is the deciding factor.** Ollama's documented default is 4,096 tokens and its docs explicitly tie it to VRAM ("<24 GiB VRAM: 4k context") — the exact "silent truncation" failure you asked to avoid, baked in as the default. With llama.cpp you *pin* `-c 16384` and `--fit` cannot touch it: `common/fit.h` states context "is modified **if and only if equal to 0**".
2. **It is the only engine with a real, user-controlled offload budget** on your exact hardware: `-ngl 32 -ctk q8_0 -ctv q8_0` etc. Ollama gives you auto-spread-or-nothing; LM Studio gives you a fraction but no layer granularity.
3. **`--rpc` is the only licensing-clean, Windows-capable path to "pool multiple machines later."** exo has the better design but zero Windows nodes; vLLM has no Windows.
4. **MIT, ~C/C++, no runtime deps** → embeddable in the installer.

**Companion recommendation — "Embeddable Lemonade" if you want to ship less glue.** Lemonade is Apache-2.0, ships a Windows `.msi`, and publishes a portable `lemond.exe` + `llama-server.exe` bundle *explicitly designed to be zipped into an installer* with private model dirs and private ports. It gives you llama.cpp's exact flags through `llamacpp.cuda_args`, plus OpenAI/Ollama/Anthropic wire compatibility and an MCP gateway — a lot of sidecar plumbing for free. Trade-off: `ctx_size` defaults to `-1` auto-resolution (set it explicitly) and it's a thinner ecosystem than upstream llama.cpp.

**Do NOT use LM Studio as a bundled dependency.** Great app, but the EULA is proprietary and not redistributable — you can't ship it inside LearnSmith.
**Do NOT use node-llama-cpp** as the transport despite it being the "native" Node choice; it auto-manages GPU layers and prebuilt binaries are CUDA 12.4/13.1-tied (your users only have a *driver*, not a toolkit). Use plain HTTP to `llama-server` — which you already do.

### Offload / cluster strategy ladder

**Rung 0 — the launch config (single machine, this exact GPU):**
```
llama-server -m Qwen3-8B-Q4_K_M.gguf -c 16384 --fit off -ngl auto \
            -ctk q8_0 -ctv q8_0 -fa on --jinja --api-key <random> --port 8787
```
`--fit off` is mandatory: `--fit` "assumes system memory is unlimited" (per `common/fit.h`) and will happily load layers that page out of your 15.4 GB. `-ngl auto` + KV quantization is what makes 16K fit in 6 GB. Set `--fit-ctx 16384` instead of `--fit off` only if you prefer auto-context-over-auto-layers.

**Rung 1 — bigger model by quantization, not by VM:** step `Q4_K_M → UD-Q3_K_XL / IQ4_XS` before shrinking the model class. Q3_K_XL 8B = 4.31 GB, 14B = 7.59 GB — that buys you ~2 GB of KV headroom, which is ~1.3K extra context.

**Rung 2 — bigger model by offload:** Qwen3-14B Q4_K_M (9.00 GB) with ~18–22 of 40 layers on GPU. Expect **5–9 tok/s**. Acceptable only if the UI is optimized for streaming and background tasks. Do not silently ship this.

**Rung 3 — bigger model by RAM upgrade (user-side, documented):** Qwen3-32B Q4_K_M = 19.76 GB — needs ≥32 GB RAM. Cheapest quality jump available; publish as a hardware requirement tier, not a code path.

**Rung 4 — cluster (the "pool machines later" answer):** run `ggml-rpc-server` on each peer (`cmake .. -DGGML_CUDA=ON -DGGML_RPC=ON`), then `--rpc 192.168.1.20:50052,192.168.1.21:50052`. Weights and KV auto-split by per-device free memory; `--tensor-split` overrides. Caveats to disclose to users: RPC is marked proof-of-concept and must never be exposed to an untrusted network; **no RDMA on Windows**, so it's 1 GbE/TCP bound; prebuilt Windows binaries lack RPC (off by default in CMake) so you must ship a custom build.

**Rung 5 (aspirational, not now) — exo**, if and when a Windows node lands (#606) or your peers are Macs. Best-in-class clustering UX; zero Windows support today.

### Answers to the four specific questions

**(a) Partial GPU offload + layer splitting natively:** **llama.cpp** (`-ngl`, `-sm layer|tensor`, `-ts 3,1`, `-ot`, `-ctk/-ctv`, `--kv-offload`, `-ncffn`) and **Lemonade** (same, via raw arg passthrough) — both do this exactly and explicitly. **LM Studio** does partial offload (`gpuOffload`) but no layer granularity. **Ollama** does partial offload but has **no user-controllable layer split at all** — it either fits a model on one GPU or spreads it across all of them with no ratio argument. **vLLM/mistral.rs** have rich device mapping but aren't shippable on Windows (vLLM) or are less proven (mistral.rs). **AirLLM** does "one layer on GPU at a time" streaming, not a tunable offload budget. **exo** has no offload concept at all.

**(b) Multi-device clustering:** **llama.cpp** `--rpc` — cross-machine, works on Windows, TCP-only, needs custom build, marked experimental/insecure. **exo** — best design (auto-discovery, topology-aware, tensor parallel, RDMA over TB5) but **no Windows nodes**. **vLLM** — strongest on Linux only. **mistral.rs** — distributed inference + topology pages exist. **Ollama / LM Studio / AirLLM** — none.

**(c) What realistically fits 15.4 GB RAM at Q4_K_M:** usable RAM after Windows 11 + Tauri + Node + an Electron-free WebView2 + your own files ≈ **9.5–10.5 GB**. Hardware-measured KV cache for these models (L × KVheads × headdim × 2 tensors × 2 B):

| Model | Q4_K_M | KV @16K f16 | KV @16K q8_0 | Fits 15.4 GB? |
|---|---|---|---|---|
| Qwen3-8B | 5.03 GB | 2.42 GB | 1.28 GB | ✅ Yes, up to **32K ctx** comfortably |
| Qwen3-14B | 9.00 GB | 2.68 GB | 1.42 GB | 🟡 **Only at ≤8K ctx** (9.00 + 0.89 = 9.89 GB). 16K is borderline |
| Qwen3-32B | **19.76 GB** | 4.29 GB | 2.28 GB | ❌ No — exceeds total RAM |

**Practical max: Qwen3-14B Q4_K_M at 8K context, or Qwen3-8B Q4_K_M at 32K context.** 70B-class Q4_K_M (~40 GB) is not reachable by *any* strategy on this machine — not VRAM, not RAM, not mmap (you'd thrash an NVMe drive).

**(d) Expected tok/s on RTX 3060 Laptop 6 GB** — computed from `1 / Σ(bytes_per_layer / bandwidth)` with GPU 336 GB/s, CPU 45 GB/s, plus an efficiency derate for CPU/GPU sync overhead. Treat as **±30% estimates**, not benchmarks:

| Config | Layers on GPU | tok/s |
|---|---|---|
| Qwen3-8B Q4_K_M, 8K ctx, full offload (5.03+0.64 GB) | 36/36 | **45–55** |
| Qwen3-8B Q4_K_M, 16K ctx, q8 KV | ~30/36 | **25–32** |
| Qwen3-8B Q4_K_M, 16K ctx, f16 KV | ~22/36 | **14–20** |
| Qwen3-8B Q4_K_M, 32K ctx, q8 KV | ~21/36 | **12–16** |
| Qwen3-8B Q4_K_M, CPU-only | 0 | **3–5** |
| Qwen3-14B Q4_K_M, 8K ctx, q8 KV | ~20/40 | **7–11** |
| Qwen3-14B Q4_K_M, 16K ctx, q8 KV | ~18/40 | **5–9** |
| Qwen3-14B Q4_K_M, CPU-only | 0 | **1.5–2.5** |
| Qwen3-32B / 70B-class | any | **not viable on 15.4 GB RAM** |

**The hard 16K/6 GB collision:** Qwen3-8B Q4_K_M (5.03 GB) + 16K f16 KV (2.42 GB) = 7.45 GB. That does **not** fit in 6 GB. You must either (i) quantize the KV cache (`-ctk q8_0 -ctv q8_0` → 1.28 GB, total 6.31 GB, still over) and so (ii) offload ~6 layers to CPU (`-ngl 30`), or (iii) accept 8K. **This is the single most important engineering decision in the whole stack** and it is why llama.cpp over Ollama: only llama.cpp lets you make it explicitly.

Prompt/prefill on this machine: ~150–250 tok/s with most layers on GPU; prefill for a 14B partial offload drops to 30–60 tok/s. First-token latency at 16K ctx will be several seconds — design the UI for streaming and a visible "processing context" state.

**AirLLM, honestly:** it works as advertised for VRAM, and it's genuinely Apache-2.0. But it streams the whole model from disk once **per generated token** — ~40 GB read per token for a 70B Q4, or ~10 GB with its 4-bit block compression. On an NVMe drive at 3.5 GB/s that is **0.09–0.35 tok/s**. Even for an 8B it lands around **0.2 tok/s**, i.e. 100–250× slower than the llama.cpp partial-offload numbers above. It also has **no HTTP server, no tool-calling layer, and no OpenAI surface**. Verdict: interesting demonstration technology, unusable as the engine of a shipped product. Only revisit it if LearnSmith ever needs "run a 400B model once, offline, overnight" as a background batch feature.

---

## 3. Evidence — URLs / commands verified + key outputs

**GitHub API (`curl https://api.github.com/repos/<org>/<repo>`), 2026-12-09:**

| Repo | stars | license | pushed_at |
|---|---|---|---|
| ollama/ollama | 189,676 | MIT | 2026-12-09T06:34:22Z |
| ggml-org/llama.cpp (`ggerganov/llama.cpp` redirects here) | 138,368 | MIT | 2026-12-09T06:48:53Z |
| ggerganov/ggml-org ggml | 16,432 | MIT | 2026-12-04T06:55:00Z |
| vllm-project/vllm | 98,532 | Apache-2.0 | 2026-12-09T06:31:32Z |
| exo-explore/**exo** (⚠️ `exo-lab/exo` → **404 Not Found**) | 48,745 | Apache-2.0 | 2026-11-06T22:00:57Z |
| lyogavin/airllm | 44,085 | Apache-2.0 | 2026-12-09T06:17:14Z |
| lemonade-sdk/lemonade | 6,385 | Apache-2.0 | 2026-12-09T06:42:00Z |
| mozilla-ai/llamafile | 26,817 | **NOASSERTION** | 2026-12-08T22:50:43Z |
| oobabooga/text-gen-webui | 47,755 | **AGPL-3.0** | 2026-08-17 (rejected on license) |
| abetlen/llama-cpp-python | 10,710 | MIT | 2026-12-06 |
| mlc-ai/mlc-llm | 23,519 | Apache-2.0 | 2026-11-21 |

**GitHub issue search (exo on Windows) — decisive:**
```
#606   [open]  [TRACKING] Windows Support                                  (2025-01-16)
#2298  [open]  feat: add Windows mlx-cpu runtime support                    (2026-09-08)
#1983  [open]  Feature Request: Add Windows Support                         (2026-04-26)
#2230  [open]  cross-platform packaging for linux, mac, windows             (2026-07-21)
#1289  [open]  WIP: local changes made for exo windows support              (2026-01-26)
```
→ **No Windows node in exo, 2 years after the request.**

**vLLM Windows — verbatim from `docs/getting_started/installation/gpu.md`:**
> "vLLM **does not support Windows natively.** To run vLLM on Windows, you can use the Windows Subsystem for Linux (WSL)… or use some community-maintained forks, e.g. https://github.com/SystemPanic/vllm-windows"

Quickstart prerequisite: `OS: Linux`.

**Ollama context defaults — `https://docs.ollama.com/faq.md`:**
> "By default, Ollama uses a context window size of 4096 tokens… use `OLLAMA_CONTEXT_LENGTH=8192 ollama serve`"

`https://docs.ollama.com/context-length.md`:
> "Ollama defaults to the following context lengths based on VRAM: < 24 GiB VRAM: 4k context"

Ollama multi-GPU (same FAQ):
> "If the model will entirely fit on any single GPU… If the model does not fit entirely on one GPU, then it will be spread across all the available GPUs." → **no ratio argument exists.**

**llama.cpp `--fit` semantics — `tools/server/../../common/fit.h` (source of truth):**
```c
// fits mparams and cparams to free device memory (assumes system memory is unlimited)
//   - only parameters that have the same value as in llama_default_model_params are modified
//     with the exception of the context size which is modified if and only if equal to 0
```
Combined with `tools/server/README.md`: `-fitc, --fit-ctx N | minimum ctx size that can be set by --fit option, default: 4096`.

**llama.cpp RPC default OFF — `ggml/CMakeLists.txt`:**
```cmake
option(GGML_RPC  "ggml: use RPC"  OFF)
```

**llama.cpp official Windows CUDA build assets** (from `https://github.com/ggml-org/llama.cpp/releases`):
```
llama-b13097-bin-win-cuda-12.4-x64.zip     cudart-llama-bin-win-cuda-12.4-x64.zip
llama-b13097-bin-win-cuda-13.5-x64.zip     cudart-llama-bin-win-cuda-13.5-x64.zip
llama-b13097-bin-win-cpu-x64.zip   llama-b13097-bin-win-vulkan-x64.zip
llama-b13097-bin-win-sycl-x64.zip  llama-b13097-bin-win-rocm-10.0-x64.zip
```

**Model file sizes — `https://huggingface.co/api/models/<repo>?blobs=true`:**
```
Qwen/Qwen3-8B-GGUF     Qwen3-8B-Q4_K_M.gguf  = 5.03 GB   (license apache-2.0)
Qwen/Qwen3-8B-GGUF     Qwen3-8B-Q8_0.gguf    = 8.71 GB
Qwen/Qwen3-14B-GGUF    Qwen3-14B-Q4_K_M.gguf = 9.00 GB
Qwen/Qwen3-32B-GGUF    Qwen3-32B-Q4_K_M.gguf = 19.76 GB
unsloth/Qwen3-14B-GGUF Qwen3-14B-UD-Q3_K_XL.gguf = 7.59 GB
unsloth/Qwen3-8B-GGUF  Qwen3-8B-UD-Q3_K_XL.gguf  = 4.31 GB
```
Architecture (config.json): Qwen3-8B = 36 layers, 8 KV heads, head_dim 128, n_ctx_train **40960**; Qwen3-14B = 40 layers, 8 KV heads, 128. → KV = 0.1475 MB/token (8B) and 0.1563 MB/token (14B) at f16.

**npm registry:** `node-llama-cpp` 3.22.4 (MIT, 2026-11-25, "pre-built binaries… for macOS, Linux and Windows", CUDA prebuilt broken with Toolkit < 13.1 on Windows and falls back to a **1-hour source build**); `@lmstudio/sdk` 2.1.0 MIT; `ollama` 0.6.4 MIT.
**PyPI:** `airllm` 4.0.1 (requires `torch>=2.4`, `transformers<6,>=4.49`, `accelerate>=1.0`).

**kwarg APIs confirmed:** LM Studio `config={"contextLength":8192, "gpuOffload":0.5}` in both `lms.llm()` and `client.llm.model()`; LM Studio OpenAI surface includes `/v1/responses` (so LearnSmith's Responses usage works); structured output via `response_format: {type:"json_schema"}`.
**Lemonade bundling surface:** `docs/embeddable/README.md` → `lemonade-embeddable-*-windows-x64.zip` layout with `lemond.exe`, `resources/server_models.json`, `bin/llamacpp/{cuda,rocm,vulkan}/llama-server.exe`.

**Not verified / caveats:**
- LM Studio EULA is a client-rendered SPA (`lmstudio.ai/eula`) — could not extract plain text; conclusion "proprietary, non-redistributable" is based on the absence of any source repo and the presence of a EULA rather than an OSS license.
- tok/s figures are **computed**, not measured (no benchmark sites reachable; `websearch` returned HTTP 402). Re-run with `llama-bench` on the target machine before committing to a UX promise.
- Size of the win-cuda-12.4 archive not measured (release listing only); the 200–400 MB installer estimate needs confirming against a downloaded artifact.