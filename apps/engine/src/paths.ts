/**
 * App-data paths — env-first, so the packaged engine bundle never depends on
 * import.meta (esbuild empties it in CJS output). The desktop shell sets:
 *   KITSUNE_ENGINE_HOME  → %APPDATA%/dev.kitsune.app/engine   (providers, probe cache)
 *   KITSUNE_SKILLS_DIR   → <install>/resources/skills         (teaching skills)
 * In dev (tsx, real ESM) both fall back to the repo layout.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The engine package dir (`apps/engine`) in dev; cwd in a CJS bundle without env vars. */
function engineRoot(): string {
  try {
    const meta = import.meta as { url?: unknown };
    if (typeof meta.url === "string" && meta.url.startsWith("file:")) {
      return path.resolve(path.dirname(fileURLToPath(meta.url)), "..");
    }
  } catch {
    /* bundled CJS — import.meta is empty; fall through to cwd */
  }
  return process.cwd();
}

/** Writable home for engine state (probe cache, providers). */
export const ENGINE_HOME =
  process.env.KITSUNE_ENGINE_HOME ?? path.resolve(engineRoot(), ".kitsune");

/** The teacher's markdown skills (`<repo>/skills`). */
export const SKILLS_DIR =
  process.env.KITSUNE_SKILLS_DIR ?? path.resolve(engineRoot(), "..", "..", "skills");

/** Shared SQLite migrations (`<repo>/apps/desktop/src-tauri/migrations`). */
export const MIGRATIONS_DIR =
  process.env.KITSUNE_MIGRATIONS_DIR ?? path.resolve(engineRoot(), "..", "desktop", "src-tauri", "migrations");