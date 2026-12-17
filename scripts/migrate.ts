import "./load-env";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/lib/db";

/**
 * Applies Drizzle-generated SQL migrations in order. Works against embedded
 * PGlite (default local dev) and any PostgreSQL database via DATABASE_URL.
 *
 * Usage: npm run db:migrate
 */
async function main() {
  const db = getDb();
  const dir = path.join(process.cwd(), "drizzle");
  if (!fs.existsSync(dir)) {
    throw new Error("No ./drizzle folder found. Run `npm run db:generate` first.");
  }
  await db.execute(
    sql.raw(`create table if not exists _cf_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`),
  );
  const appliedRaw = (await db.execute(sql.raw("select name from _cf_migrations"))) as unknown;
  const appliedRows: Array<{ name: string }> = Array.isArray(appliedRaw)
    ? (appliedRaw as Array<{ name: string }>)
    : ((appliedRaw as { rows?: Array<{ name: string }> }).rows ?? []);
  const applied = new Set(appliedRows.map((r) => r.name));

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  let count = 0;
  for (const file of files) {
    if (applied.has(file)) {
      console.log(`• already applied: ${file}`);
      continue;
    }
    const raw = fs.readFileSync(path.join(dir, file), "utf8");
    const statements = raw
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    console.log(`→ applying ${file} (${statements.length} statements)`);
    for (const statement of statements) {
      await db.execute(sql.raw(statement));
    }
    await db.execute(sql.raw(`insert into _cf_migrations (name) values ('${file.replace(/'/g, "''")}')`));
    count++;
  }
  console.log(count === 0 ? "Database is already up to date." : `Applied ${count} migration(s).`);
}

main()
  .catch((error) => {
    console.error("Migration failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });

// Keep the crypto import available for environments where migration hashes are desired later.
void crypto;
