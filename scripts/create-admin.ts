import "./load-env";
import { eq } from "drizzle-orm";
import { closeDb, db, getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { hashPassword, passwordPolicyError } from "@/lib/auth/password";
import { newId, randomToken } from "@/lib/crypto";
import { ensureProfileForUser } from "@/lib/data/profile";

/**
 * Creates (or resets the password of) an admin account.
 *
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='strong-password' npm run admin:create
 *   npm run admin:create -- --email you@example.com --reset
 *
 * When ADMIN_PASSWORD is empty a strong random password is generated and
 * printed ONCE. Only a scrypt hash is stored in the database.
 */
async function main() {
  getDb();
  const args = process.argv.slice(2);
  const flag = (name: string): string | undefined => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const email = (flag("--email") || process.env.ADMIN_EMAIL || "admin@example.com").trim().toLowerCase();
  const reset = args.includes("--reset");
  let password = flag("--password") || process.env.ADMIN_PASSWORD || "";
  let generated = false;
  if (!password) {
    password = `${randomToken(9)}-${randomToken(6)}Aa1!`;
    generated = true;
  }
  const policyError = passwordPolicyError(password);
  if (policyError) throw new Error(policyError);

  const hash = await hashPassword(password);
  const existing = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];

  let user = existing;
  if (existing) {
    if (reset) {
      await db.update(users).set({ passwordHash: hash }).where(eq(users.id, existing.id));
      console.log(`↺ Password reset for ${email}`);
    } else {
      console.log(`• Admin account already exists for ${email} (pass --reset to change the password).`);
    }
  } else {
    const [created] = await db
      .insert(users)
      .values({ id: newId("usr"), email, passwordHash: hash, role: "admin" })
      .returning();
    user = created!;
    console.log(`✓ Created admin account: ${email}`);
  }

  if (user) await ensureProfileForUser(user.id, user.email);

  if (generated) {
    console.log("\n┌──────────────────────────────────────────────────────────");
    console.log("│ Generated admin password (shown once — save it now):");
    console.log(`│ ${password}`);
    console.log("└──────────────────────────────────────────────────────────\n");
  }
}

main()
  .catch((error) => {
    console.error("Could not create admin:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
