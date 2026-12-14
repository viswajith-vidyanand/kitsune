# Kitsune — competitive landscape (Dec 2026)

**Brief.** Kitsune is a free, local-first desktop classroom: it turns your own
materials (PDF/PPTX/YouTube/web) into lessons taught by an animated fox — slides,
video segments, sequentially-gated quizzes with reasoning capture, a grounded
tutor, spaced review, and a knowledge map. No account, no key, no cloud call,
zero cost, all on one Windows machine with an 8B model.

**Strategic tension:** *privacy/zero-cost × pedagogical depth.*
**White space:** the local-first ∩ teaching intersection — nobody occupies both.

**Method:** competitor set scoped and tiered (direct / adjacent / aspirational),
then scored 1–5 on eight dimensions. Sources are the products' own sites and
docs, fetched December 2026; anything not directly verified is marked *(est.)*.

---

## The field

### Direct — they teach from your materials

| | Model & price | Where it runs | What it does |
|---|---|---|---|
| **LearnHarness** | Free, AGPL-3.0, 17.9k★ | Desktop (mac/Win/Linux), **local storage but requires API keys or a subscription** (Claude/ChatGPT/Copilot/Grok, Claude Code CLI, or a custom OpenAI-compatible endpoint) | The deepest pedagogy: probe → minimal dependency tree → teach one reasoning step at a time (predict/explain/check) → adaptive practice, persistent proposition graph, dictation, web search. Explicitly states "local storage does not mean offline processing". |
| **StudyFetch** | Freemium + premium, 9M+ users, funded (50–200 staff) | Web + iOS + Android, cloud | Turns course materials into notes, flashcards, quizzes, tests, study plans, live-lecture notes, roleplay, games; AI tutor "Sparky"; **every tool cites back to your materials**; syncs across devices. |
| **NotebookLM** (now *Gemini Notebook*) | Free tier, Google account | Cloud (Gemini) | Grounded Q&A over your sources + audio/video overviews, mind maps, slide decks. The polish and scale reference. |
| **Khanmigo** | Paid subscription, US-only | Cloud (GPT-4-class) | Socratic tutor over **Khan's own content library**, not your materials. Institutional/district-ready. |

### Adjacent — pressure at the edges

| | Model & price | Where it runs | Why it matters |
|---|---|---|---|
| **AnythingLLM** | Free, MIT, **69k★**, YC-backed | Desktop + Android + optional cloud | **The local-first incumbent.** No accounts, no keys, no token limits; llama.cpp engine (via AMD Lemonade) + Foundry Local; document knowledge, on-device meeting assistant, dictation, background jobs, enterprise logos (Merck, Nokia, Oracle, NVIDIA). It is a document-chat assistant — it does **not** teach. |
| **Anki 26.11** | Free, open source, sync via AnkiWeb | Desktop + mobile | The spaced-repetition gold standard (100k+ card decks, add-ons). No teaching, no source ingestion; AI only via add-ons. The benchmark Kitsune's scheduler is measured against. |
| **Onyx** (ex-Danswer) | Open source, self-hosted (Docker) | Server + desktop app | Team RAG with any LLM (incl. local). Search, not study. |
| **RemNote / Obsidian + AI plugins** *(est.)* | Freemium / paid plugins | Desktop-first, local files | Local-first notes with SR (RemNote) or local AI via local endpoints (Obsidian). Closest "user-owned data + AI" alternatives for note-takers. |

### Aspirational — the maturity bar

NotebookLM's product polish and free-tier generosity; StudyFetch's distribution
(9M users, iOS/Android sync); AnythingLLM's community (69k★, 300+ contributors,
enterprise trust).

---

## Scorecard (1–5, 5 = best)

| | Kitsune | LearnHarness | StudyFetch | NotebookLM | Khanmigo | AnythingLLM | Anki |
|---|---|---|---|---|---|---|---|
| **Local-first / works offline** | **5** | 2 | 1 | 1 | 1 | **5** | 4 |
| **Zero cost by default** | **5** | 1 | 2 | 2 | 1 | **5** | **5** |
| **Privacy (nothing leaves the box)** | **5** | 2 | 1 | 1 | 1 | **5** | 4 |
| **Teaches from *your* materials** | **5** | **5** | **5** | **5** | 1 | 2 | 1 |
| **Pedagogical depth** (adaptive, repair, SR, reasoning) | 4 | **5** | 3 | 2 | 3 | 1 | **5** |
| **Grounded answers with citations** | 4 | 4 | 4 | 4 | 2 | 3 | 1 |
| **Cross-device / mobile** | 1 | 2 | **5** | 4 | 3 | 4 | **5** |
| **First-run ease** (no GPU/model download) | 2 | 4 | **5** | **5** | 4 | 3 | **5** |
| **Total (of 40)** | **31** | **25** | **26** | **24** | **18** | **28** | **27** |

Read it honestly: **Kitsune leads on every axis that describes *how it runs*, and
loses on every axis that describes *reach*.** That is the whole strategic picture
in one sentence.

---

## Pros (Kitsune's real advantages)

1. **The white space is genuinely empty.** Local-first *and* teaching is an
   unoccupied intersection: AnythingLLM owns local-first but is a chat assistant;
   LearnHarness teaches best but needs keys; StudyFetch ships to 9M users but is
   cloud freemium. Nobody else teaches offline for free.
2. **Privacy is structural, not a policy.** No account, no telemetry, no API key,
   no cloud call in the default path. For exam material under NDA, medical or
   legal notes, or anyone who simply refuses to upload, this is the only option
   that doesn't ask them to trust a privacy policy.
3. **Zero marginal cost, forever.** One GPU, one 4.7 GB model file, unlimited
   lessons. No quota to hit, no subscription to cancel, no "your free tier ended".
4. **Honest by construction.** ETAs are measured on the machine (53.4 tok/s →
   ≈11 min), never promised; quiz grading is deterministic and always explains;
   the teacher says "Let's look at this one again" instead of silently scoring.
5. **The pedagogy stack is real, not a chatbot.** Sequentially-gated lessons,
   reasoning + confidence captured on every answer, wrong answers repaired with
   the learner's own words, spaced review they can trust (SM-2, deterministic),
   and a knowledge map derived from what they actually answered.
6. **An artifact, not a service.** A 419 MB installer that runs on one machine
   with no server, no account, no internet. That's a thing nobody can take away.

## Cons (where Kitsune loses)

1. **One machine, one user.** No sync, no mobile, no web, no sharing. The moment
   someone studies on a laptop and a phone, Kitsune loses to StudyFetch/Anki.
2. **The model ceiling is an 8B.** On a 15.4 GB / RTX 3060-class machine the
   cloud frontier models (and LearnHarness's Claude-backed probe) reason better
   than qwen3:8b. Kitsune's *method* is competitive; its *brain* is not — yet.
3. **First-run friction.** A fresh machine needs a 4.7 GB model staged by hand.
   Competitors' first run is "sign up". (F11 fixes this; it's the single
   highest-leverage gap.)
4. **Speed is hardware-gated.** 53 tok/s needs a gaming GPU. On CPU it's
   unusably slow for generation, so the addressable audience is narrower.
5. **Depth vs. the best.** LearnHarness's probe → minimal-dependency-tree is
   still ahead of Kitsune's exam-weighted planning; its persistent graph is
   richer than Kitsune's derived one. Kitsune borrows from it (reasoning capture,
   flashcards, graph) but hasn't ported the probe.
6. **Polish and reach.** One developer, no marketing, an unsigned installer,
   English-only, and a UI that's charming but not "Apple-grade". Against 9M users
   and a Google free tier, discovery is the real bottleneck — not capability.
7. **No audio.** Dictation/TTS is deferred; competitors ship it by default.

---

## What this says to do next (in order)

1. **F11 — first-run model download.** Turns the biggest con into a non-issue;
   it's the difference between "runs on my machine" and "anyone can run this".
2. **Ship the probe (LearnHarness's §1).** A short pre-assessment that locates
   where understanding ends, feeding the planner. Closes the pedagogy gap to the
   one competitor who is ahead — and it's portable logic.
3. **A one-page README that says exactly this.** "The only local-first teaching
   app. No account, no key, no cloud. Free forever." Then post it where the
   local-first/AI-study audiences already are (r/LocalLLaMA, HN, Anki forums,
   the AnythingLLM/Onyx comparison pages).
4. **Export, not sync.** Until sync exists, let a learner export their lessons +
   graph as a single file — cheap, and it answers "can I move this?" honestly.
5. **Leave mobile alone.** It's the wrong fight for one developer; win the
   offline-exam-prep use case first (that's your own KTU notes — the exact user).