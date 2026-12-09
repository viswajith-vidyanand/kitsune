# Third-party licenses

LearnSmith bundles these tools in the shipped installer (sidecars) and credits
them. Sources are pinned by `scripts/fetch-sidecars.mjs`; keep this file in sync
when a pin changes.

| Component | License | Notes |
|---|---|---|
| LearnSmith (this app) | MIT | — |
| Tauri | Apache-2.0 OR MIT | shell |
| llama.cpp (`llama-server`) | MIT | chat model server |
| whisper.cpp | MIT | ASR; word timestamps |
| Whisper GGML models | MIT | OpenAI weights, MIT-licensed |
| Silero VAD | MIT | voice activity detection |
| yt-dlp | Unlicense (public domain) | YouTube metadata/audio |
| FFmpeg (BtbN **LGPL** build) | LGPL-2.1+ | **license pin D9: the GPL "essentials" build is not shipped** |
| Ollama | MIT | embeddings server only |
| embeddinggemma-2 | Apache-2.0 | embedding model (v1 was Gemma-licensed; v2 is the fix) |
| nomic-embed-text | Apache-2.0 | embedding fallback |
| Qwen3 (chat model) | Apache-2.0 | GGUF via llama.cpp |
| Kev-0.8B (jaredpalmer/kev) | Apache-2.0 | calibrated decision model; base Qwen Apache-2.0 |
| Scrapling | BSD-3-Clause | tier-2 web fetch |
| @openmaic/dsl, generation, renderer, importer | MIT | lesson engine pieces (npm) |
| SearXNG (optional sidecar) | **AGPL-3.0** | shipped **unmodified**, as a separate process, with this notice + license text in About; never vendored or modified without publishing the patch (D15b) |
| Kokoro-82M / sherpa-onnx (optional TTS, later) | Apache-2.0 | — |

Attribution texts live in each tool's own distribution; this file records the
matrix and the deliberate license decisions (D9 ffmpeg, D15b SearXNG).