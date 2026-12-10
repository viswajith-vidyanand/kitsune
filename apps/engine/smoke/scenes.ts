/** Debug: what does generateSceneContent send for a quiz scene? */
import { generateSceneContent } from "@openmaic/generation";
import { toSceneOutline } from "../src/agent/scenes.js";

const aiCall = (async (system: string, user: string) => {
  console.log("=== SYSTEM (first 300) ===");
  console.log(system.slice(0, 300));
  console.log("=== USER (first 300) ===");
  console.log(user.slice(0, 300));
  return '{"questions":[]}';
}) as never;

const outline = toSceneOutline(
  { id: "M2", title: "t", summary: "s" },
  { type: "quiz", title: "Clipper check", teaches: "Identify the clipped half-cycle" },
  1
);
console.log("outline type:", outline.type, "| quizConfig:", JSON.stringify((outline as { quizConfig?: unknown }).quizConfig));
try {
  const c = await generateSceneContent(outline, aiCall);
  console.log("content:", JSON.stringify(c));
} catch (e) {
  console.log("ERR:", (e as Error).message);
}