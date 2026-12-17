/**
 * Next.js instrumentation hook. Runs once when a server process boots.
 * Registers graceful shutdown for Node.js so embedded PGlite can flush and
 * close cleanly (Postgres pools are closed too). Kept tiny and guarded so the
 * edge bundle never pulls in Node-only database code.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const mod = await import("./instrumentation-node");
    mod.registerNodeShutdown();
  }
}
