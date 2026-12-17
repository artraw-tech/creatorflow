import "./load-env";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Generates strong random secrets for a new installation.
 *
 *   npm run keys:generate           -> prints values to paste into your host
 *   npm run keys:generate -- --write -> creates/updates .env.local
 *
 * Safe to re-run: existing non-empty values in .env.local are preserved
 * (so you do not invalidate sessions / encrypted tokens) unless you pass --force.
 */

function randomBase64Url(bytes: number): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

const generated: Record<string, string> = {
  AUTH_SECRET: randomBase64Url(48),
  ENCRYPTION_KEY: crypto.randomBytes(32).toString("hex"),
  DOWNLOAD_SIGNING_SECRET: randomBase64Url(36),
  CRON_SECRET: randomBase64Url(28),
  META_WEBHOOK_VERIFY_TOKEN: randomBase64Url(18),
  N8N_WEBHOOK_SECRET: randomBase64Url(24),
};

const args = new Set(process.argv.slice(2));
const shouldWrite = args.has("--write");
const force = args.has("--force");

if (!shouldWrite) {
  console.log("\nGenerated secrets (paste into your host's environment variables):\n");
  for (const [key, value] of Object.entries(generated)) {
    console.log(`${key}="${value}"`);
  }
  console.log("\nTip: run `npm run keys:generate -- --write` to write them into .env.local automatically.\n");
  process.exit(0);
}

const target = path.join(process.cwd(), ".env.local");
const envExample = path.join(process.cwd(), ".env.example");
let content = "";
if (fs.existsSync(target)) {
  content = fs.readFileSync(target, "utf8");
} else if (fs.existsSync(envExample)) {
  content = fs.readFileSync(envExample, "utf8");
}

for (const [key, value] of Object.entries(generated)) {
  const line = `${key}="${value}"`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(content)) {
    const existing = new RegExp(`^${key}="?([^"\\n]*)"?\\s*$`, "m").exec(content)?.[1]?.trim();
    if (existing && existing.length >= 24 && !force) {
      console.log(`• kept existing ${key}`);
      continue;
    }
    content = content.replace(re, line);
  } else {
    content += `${content.endsWith("\n") || content === "" ? "" : "\n"}${line}\n`;
  }
  console.log(`✓ wrote ${key}`);
}

fs.writeFileSync(target, content, { mode: 0o600 });
console.log(`\nSecrets saved to ${target} (mode 600). Restart your dev server to pick them up.

If you re-generate keys on an existing database, previously encrypted values
(Instagram tokens, API keys in app_settings) cannot be decrypted. Keep
ENCRYPTION_KEY stable or reconnect accounts after rotating it.`);
