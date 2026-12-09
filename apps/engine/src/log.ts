/** Tiny timestamped logger for the engine sidecar. */
export function createLogger(scope: string) {
  const at = () => new Date().toISOString().slice(11, 19);
  return {
    info: (...args: unknown[]) => console.log(`[${at()}] [${scope}]`, ...args),
    warn: (...args: unknown[]) => console.warn(`[${at()}] [${scope}]`, ...args),
    error: (...args: unknown[]) => console.error(`[${at()}] [${scope}]`, ...args)
  };
}