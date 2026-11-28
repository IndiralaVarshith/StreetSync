/**
 * Account administration from the server (needs database access, so it cannot be abused from the web).
 *
 *   npm run user -- admin  someone@example.com   -> make an admin (also marks the email verified)
 *   npm run user -- verify someone@example.com   -> mark the email verified (officials need this)
 *   npm run user -- user   someone@example.com   -> remove admin rights
 */
try {
  process.loadEnvFile();
} catch {
  /* no .env file */
}

import { eq } from "drizzle-orm";
import { db, schema } from "../src/lib/db";

async function main() {
  const [action, rawEmail] = process.argv.slice(2);
  const email = rawEmail?.trim().toLowerCase();
  if (!["admin", "verify", "user"].includes(action) || !email) {
    console.log("Usage: npm run user -- <admin|verify|user> <email>");
    process.exit(1);
  }
  const u = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (!u) {
    console.error(`No account with email ${email}. Sign up first.`);
    process.exit(1);
  }
  const set =
    action === "admin"
      ? { role: "admin" as const, emailVerified: true }
      : action === "verify"
        ? { emailVerified: true }
        : { role: "user" as const };
  await db.update(schema.users).set(set).where(eq(schema.users.id, u.id));
  console.log(`Done: ${email} -> ${action}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
