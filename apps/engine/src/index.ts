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
import { createLogger } from "./log.js";

const log = createLogger("engine");
const cfg = loadConfig();

createEngine(cfg).listen(cfg.port, "127.0.0.1", () => {
  log.info(`ready on http://127.0.0.1:${cfg.port} — model ${cfg.modelName} @ ${cfg.modelBaseUrl} (ctx ${cfg.contextLen})`);
});