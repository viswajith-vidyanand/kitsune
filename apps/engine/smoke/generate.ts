/** Step 7 smoke: real generation — 1-module outline through OpenMAIC's engine
 *  on the local model, then the jobs polling contract. */
const BASE = process.env.LEARNSMITH_ENGINE_URL ?? "http://127.0.0.1:8781";
const started = Date.now();

const outline = {
  title: "Wave Shaping Circuits — quick module",
  description: "A one-module test classroom built by OpenMAIC's scene engine on the local model.",
  modules: [
    {
      id: "M1",
      title: "Clippers and clampers",
      summary: "Series/parallel clippers and diode clampers with derivations",
      scenes: [
        { type: "slide", title: "Series clipper derivation", teaches: "Derive the output waveform of a series clipper and state when the diode conducts" },
        { type: "quiz", title: "Clipper check", teaches: "Identify which half-cycle a series clipper removes" }
      ]
    }
  ]
};

const gen = await fetch(`${BASE}/api/generate`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  signal: AbortSignal.timeout(60_000),
  body: JSON.stringify({ outlineId: "out_smoke7", outline })
});
const job = await gen.json();
console.log(`[smoke] generate: ${gen.status} jobId=${job.jobId}`);

for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 15_000));
  const s = await (await fetch(`${BASE}${job.pollUrl}`, { signal: AbortSignal.timeout(10_000) })).json();
  console.log(
    `[smoke] ${Math.round((Date.now() - started) / 1000)}s status=${s.status} step=${s.step} modules=${s.modulesReady}/${s.modulesTotal}${s.warning ? ` warning=${s.warning}` : ""}`
  );
  if (s.done) {
    console.log("[smoke] result:", JSON.stringify(s.result ?? s.error));
    if (s.result?.lessonId) {
      const lesson = await (await fetch(`${BASE}/api/lessons/../outlines/out_smoke7`, { signal: AbortSignal.timeout(10_000) }).catch(() => null));
      const l = await (await fetch(`${BASE}/api/lessons/${s.result.lessonId}`, { signal: AbortSignal.timeout(10_000) }).catch(() => null));
      if (l?.ok !== false) {
        const body = await l.json();
        console.log("[smoke] lesson:", body.lesson?.title, "modules:", body.lesson?.dsl?.modules?.length);
        const scenes = body.lesson?.dsl?.modules?.flatMap((m: { scenes: unknown[] }) => m.scenes) ?? [];
        console.log("[smoke] scenes built:", scenes.length, "| first scene keys:", Object.keys(scenes[0] ?? {}).join(", "));
      }
    }
    break;
  }
}