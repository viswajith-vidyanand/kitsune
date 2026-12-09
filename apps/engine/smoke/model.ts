/** Step 2 smoke: one real chat + one structured-JSON call against the local llama-server. */
import { loadConfig } from "../src/config.js";
import { chatCompletion, generateJson } from "../src/model/client.js";
import { createLocalAICall } from "../src/model/aicallfn.js";

const cfg = loadConfig();
const prompt = process.argv.slice(2).join(" ") || "In one sentence, what is a clamper circuit?";

const reply = await chatCompletion({ messages: [{ role: "user", content: prompt }] }, cfg);
console.log("[smoke] chat:", reply.content.trim().slice(0, 200));
console.log("[smoke] usage:", JSON.stringify(reply.usage));

const { value, attempts } = await generateJson(
  {
    system: "You answer with a single JSON object. No prose, no fences.",
    user: 'Return {"topic": "<the circuit topic>", "difficulty": <1-5>} for wave shaping circuits.'
  },
  cfg
);
console.log("[smoke] json:", JSON.stringify(value), `(attempts=${attempts})`);

const aiCall = createLocalAICall(cfg);
const viaCall = await aiCall("You are terse.", "Name one application of a clipper.");
console.log("[smoke] AICallFn:", viaCall.trim().slice(0, 160));