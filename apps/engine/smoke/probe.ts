/** Step 2 smoke: measure this machine's tok/s + TTFT, print the ETA implication. */
import { loadConfig } from "../src/config.js";
import { measureThroughput, formatEta, estimateLessonEtaSeconds } from "../src/model/probe.js";

const cfg = loadConfig();
const r = await measureThroughput(cfg);
console.log(`[probe] model=${r.model} ctx=${r.contextLen}`);
console.log(`[probe] tok/s=${r.tokPerSec}  ttft=${r.ttftMs}ms`);
console.log(`[probe] a 15-scene lesson would take ${formatEta(estimateLessonEtaSeconds({ scenes: 15, tokPerSec: r.tokPerSec }))} on this machine`);