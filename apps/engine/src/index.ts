/**
 * LearnSmith engine — Step 2: model client live.
 *
 * Binds 127.0.0.1 only (D13). Routes:
 *   GET  /health
 *   GET  /api/config
 *   GET  /api/system/info          (GPU/RAM/CPU — the ETA screen's hardware panel)
 *   POST /api/model/probe           (measure this machine's tok/s; ui-spec §6)
 *   GET  /api/model/probe           (cached)
 */
import { loadConfig } from "./config.js";
import { createEngine } from "./routes.js";
import { TeacherEventBus } from "./teacher/events.js";
import { loadSkills } from "./skills.js";
import { createLogger } from "./log.js";

const log = createLogger("engine");
const cfg = loadConfig();
const bus = new TeacherEventBus();

loadSkills().then(({ skills, errors }) => {
  if (errors.length) log.warn("skill load errors", errors);
  log.info(`skills loaded: ${skills.map((s) => s.id).join(", ") || "(none)"}`);
});

createEngine(cfg, undefined, bus).listen(cfg.port, "127.0.0.1", () => {
  log.info(`ready on http://127.0.0.1:${cfg.port} — model ${cfg.modelName} @ ${cfg.modelBaseUrl} (ctx ${cfg.contextLen})`);
});