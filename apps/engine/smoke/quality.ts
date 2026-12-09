/** Quality probe: a realistic Step-6-style outline generation on the local model. */
import { loadConfig } from "../src/config.js";
import { generateJson } from "../src/model/client.js";
import { formatEta, estimateLessonEtaSeconds } from "../src/model/probe.js";

const cfg = loadConfig();

const OUTLINE_SCHEMA = `{
  "title": "string",
  "description": "string (2 sentences max)",
  "modules": [
    { "id": "string", "title": "string", "summary": "string (1-2 sentences)",
      "scenes": [ { "type": "slide | quiz | interactive", "title": "string", "teaches": "string (one specific learning objective)" } ] }
  ]
}`;

const SYSTEM = `You are the outline planner of a local teaching engine.
You output ONLY a JSON object matching this schema:
${OUTLINE_SCHEMA}
Rules: 3-5 modules, 2-4 scenes each, each scene ONE learning objective.
Scene types: slide (explanation + derivation), quiz (check for understanding), interactive (simulation/game).
No prose. No markdown fences. Reply with the JSON object only.`;

const USER = `Create an exam-prep outline for "ECT281 Electronic Circuits" (KTU minor exam) covering:
Module 1 wave shaping circuits (clippers, clampers, rectifiers), Module 2 multistage amplifiers
(coupling, cascading, frequency response), Module 3 operational amplifiers (inverting/non-inverting
amplifiers, comparators, integrators/differentiators), Module 4 feedback amplifiers (topologies,
gain with feedback, stability).
Weight by exam importance: derivations and standard problem types first.`;

const sw = Date.now();
const { value, attempts } = await generateJson({ system: SYSTEM, user: USER }, cfg);
const elapsed = (Date.now() - sw) / 1000;

console.log(`attempts=${attempts} in ${elapsed.toFixed(1)}s\n`);
console.log(JSON.stringify(value, null, 2));

const scenes = (value as { modules: { scenes: unknown[] }[] }).modules.reduce(
  (n, m) => n + m.scenes.length,
  0
);
console.log(`\n--- scenes: ${scenes} | full lesson ETA at measured speed: ${formatEta(estimateLessonEtaSeconds({ scenes, tokPerSec: 44 }))} ---`);