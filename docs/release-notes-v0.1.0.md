# Kitsune v0.1.0 — first release

A local-first desktop classroom that turns your own materials into fox-taught
lessons. Everything runs on your machine: your PDFs, slides and notes never
leave the computer, and the teacher is a local Qwen3 model on your own GPU.

## What's included

- **A demo session, built in**. A fresh install opens on a *Vibecoding Core Loop
  & Verification* classroom — a real session this app generated from its own
  pipeline, so you can see what a lesson feels like before building your own.
  Delete it whenever you like.
- **Bring your own material.** PDFs, PPTX decks, Markdown notes, YouTube links
  and web pages. Text is extracted locally (OCR checks for scans, Whisper for
  audio) and stays on device.
- **A planned, then built, classroom.** The teacher plans an outline first — you
  review and edit it — then builds module by module in the background, saving
  as it goes so a closed app never loses finished work.
- **Slides, video segments, interactive labs and graded quizzes.** The fox
  reacts to what you do, and every quiz answer records what you actually
  thought, not just whether you got it right.
- **The teacher remembers.** Spaced-review flashcards (an SM-2 variant), a
  knowledge map derived from what you answered, and a tutor that cites the
  passages it used. When you build the next classroom, the teacher weaves in
  the spots you previously got wrong.

## Requirements — please read

- **Windows 10/11, 64-bit.**
- **An NVIDIA GPU with 6 GB or more of VRAM is strongly recommended.** The
  bundled llama-server offloads to CUDA; on the GPU a module builds in a couple
  of minutes (~40–55 tok/s measured on a 6 GB laptop card). It does run on the
  CPU, but expect single-digit tokens per second — usable, not pleasant.
- **The model is not in the installer.** The 4.7 GB GGUF ships separately to
  keep the download small. On first run the app tells you it is missing and
  where to put it; place `qwen3-8b-q4_k_m.gguf` in
  `%LOCALAPPDATA%\dev.kitsune.app\models\` (the Setup screen offers a
  hardware-matched list). Nothing is faked until then — the app opens and
  explains rather than pretending.

## What changed since the first public build

This installer is the first one that contains the adversarial review fixes
(43 findings across the Rust core, the Node engine and the React UI). The ones
that mattered:

- The window no longer leaks the model server on close — four orphaned
  `llama-server.exe` processes had been holding port 8080 hostage, and the app
  could not see it.
- A crash during a database migration can no longer brick the app silently for
  good (it used to be unrecoverable in a release build with no console).
- One thrown error inside a build no longer kills the engine until you
  relaunch; the job fails with its reason instead.
- Retrying an interrupted build no longer discards the modules already built.
- The lesson export no longer interpolates your material unescaped into HTML.
- The review screen no longer renders twice and double-grade your flashcards.
- Attaching a PDF in the tutor no longer fails on every real document.

## Known limitations

- **English only.** Model output and ingest follow the material you give it.
- **No audio narration or TTS** in this release — deliberately deferred until
  the teaching loop is solid.
- **First-run ETA is honest, not fast.** A four-module classroom takes roughly
  10–15 minutes on the GPU. The app says so before you start.

## Verifying the download

`Kitsune_0.1.0_x64-setup.exe` installs per-user to
`%LOCALAPPDATA%\Kitsune\kitsune.exe`. Silent install:

```
Kitsune_0.1.0_x64-setup.exe /S
```

MIT licensed. Issues and PRs welcome.