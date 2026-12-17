import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

/**
 * The app targets PostgreSQL. Both node-postgres (Supabase, Neon, RDS, Docker)
 * and embedded PGlite (zero-setup local dev / single-node self-hosting) are
 * supported through the same Drizzle schema and query builder.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

type DbGlobals = {
  __creatorflowDb?: Database;
  __creatorflowPool?: Pool;
  __creatorflowPglite?: PGlite;
  __creatorflowDriver?: "postgres" | "pglite";
};

const g = globalThis as unknown as DbGlobals;

export function dbDriver(): "postgres" | "pglite" {
  if (g.__creatorflowDriver) return g.__creatorflowDriver;
  const url = process.env.DATABASE_URL?.trim();
  const explicit = process.env.DB_DRIVER?.trim().toLowerCase();
  if (explicit === "postgres" || explicit === "pglite") return explicit;
  return url ? "postgres" : "pglite";
}

export function getDb(): Database {
  if (g.__creatorflowDb) return g.__creatorflowDb;

  const driver = dbDriver();
  try {
    if (driver === "postgres") {
      const url = process.env.DATABASE_URL?.trim();
      if (!url) {
        throw new Error("DB_DRIVER=postgres requires DATABASE_URL to be set.");
      }
      const pool = new Pool({
        connectionString: url,
        max: Number(process.env.DATABASE_POOL_MAX ?? 5),
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 15_000,
        allowExitOnIdle: true,
      });
      pool.on("error", (err) => {
        console.error("[db] idle postgres client error:", err.message);
      });
      g.__creatorflowPool = pool;
      g.__creatorflowDb = drizzleNodePg(pool, { schema }) as unknown as Database;
      g.__creatorflowDriver = "postgres";
    } else {
      const dir = process.env.PGLITE_DATA_DIR?.trim() || ".data/pglite";
      if (dir !== ":memory:" && dir !== "memory://") {
        const absolute = path.isAbsolute(dir) ? dir : path.join(process.cwd(), dir);
        fs.mkdirSync(absolute, { recursive: true });
      }
      const client = new PGlite(dir);
      g.__creatorflowPglite = client;
      g.__creatorflowDb = drizzlePglite(client, { schema }) as unknown as Database;
      g.__creatorflowDriver = "pglite";
    }
    return g.__creatorflowDb;
  } catch (error) {
    console.error(
      `[db] failed to initialize (${driver}). For local development leave DATABASE_URL empty to use PGlite, or run "npm run db:setup".`,
      error,
    );
    throw error;
  }
}

/** Lazy proxy so importing the module never opens a connection during build. */
export const db: Database = new Proxy({} as Database, {
  get(_target, prop) {
    const real = getDb() as unknown as Record<PropertyKey, unknown>;
    const value = real[prop];
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(real) : value;
  },
});

export async function closeDb(): Promise<void> {
  try {
    if (g.__creatorflowPool) {
      await g.__creatorflowPool.end();
      g.__creatorflowPool = undefined;
    }
    if (g.__creatorflowPglite) {
      await g.__creatorflowPglite.close();
      g.__creatorflowPglite = undefined;
    }
  } finally {
    g.__creatorflowDb = undefined;
    g.__creatorflowDriver = undefined;
  }
}

export function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; cause?: { code?: string } };
  return e.code === "23505" || e.cause?.code === "23505";
}

export { schema };
export * from "./schema";
