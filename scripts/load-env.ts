import { config } from "dotenv";

/**
 * Loads .env.local first, then .env (Next.js convention). Values already set
 * in the process environment always win because dotenv never overrides them.
 */
config({ path: [".env.local", ".env"], quiet: true });
