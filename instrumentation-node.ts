type ShutdownGlobal = typeof globalThis & { __creatorflowShutdownHooked?: boolean };

/**
 * Best-effort graceful shutdown: closes the database (flushing PGlite's WAL
 * and draining pg pools) when the server receives SIGTERM/SIGINT, then exits.
 * Important for local PGlite installs where a hard kill can leave an
 * un-checkpointed WAL behind.
 */
export function registerNodeShutdown(): void {
  // Build workers are torn down with SIGTERM — don't intercept them.
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const g = globalThis as ShutdownGlobal;
  if (g.__creatorflowShutdownHooked) return;
  g.__creatorflowShutdownHooked = true;

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    // Never hang the process if closing takes too long.
    const timer = setTimeout(() => process.exit(0), 4000);
    timer.unref?.();
    void import("./lib/db")
      .then(({ closeDb }) => closeDb())
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(timer);
        console.info(`[creatorflow] closed database on ${signal}, exiting.`);
        process.exit(0);
      });
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}
