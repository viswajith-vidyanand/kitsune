/**
 * Kitsune engine â€” Step 2: model client live.
 *
 * Binds 127.0.0.1 only (D13). Routes:
 *   GET  /health
 *   GET  /api/config
 *   GET  /api/system/info          (GPU/RAM/CPU â€” the ETA screen's hardware panel)
 *   POST /api/model/probe           (measure this machine's tok/s; ui-spec Â§6)
 *   GET  /api/model/probe           (cached)
 */
import { loadConfig, syncConfigFromRegistry } from "./config.js";
import { createEngine } from "./routes.js";
import { TeacherEventBus } from "./teacher/events.js";
import { GenerationRunner } from "./agent/runner.js";
import { openDb } from "./storage.js";
import { loadSkills } from "./skills.js";
import { createLogger } from "./log.js";

const log = createLogger("engine");

async function main() {
  const cfg = loadConfig();
  await syncConfigFromRegistry(cfg);
  const bus = new TeacherEventBus();
  const storage = openDb();
  const runner = new GenerationRunner(storage, cfg, bus);

  // A job left "running" by a previous engine that crashed can never finish.
  // The Rust core only sweeps when IT restarts, so without this the app showed
  // a build mid-flight (running, ETA counting) that would never progress again.
  const swept = storage.jobs.sweepStale();
  if (swept > 0) log.warn(`swept ${swept} stale job(s) from a previous engine run`);

  loadSkills().then(({ skills, errors }) => {
    if (errors.length) log.warn("skill load errors", errors);
    log.info(`skills loaded: ${skills.map((s) => s.id).join(", ") || "(none)"}`);
  });

  createEngine(cfg, storage, bus, runner).listen(cfg.port, "127.0.0.1", () => {
    log.info(`ready on http://127.0.0.1:${cfg.port} — model ${cfg.modelName} @ ${cfg.modelBaseUrl} (ctx ${cfg.contextLen})`);
  });
}

void main();