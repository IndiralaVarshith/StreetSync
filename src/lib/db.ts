import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { __libsql?: Client };

// DATABASE_* is ours; TURSO_* is what Vercel's Turso integration sets automatically.
const url = process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "file:local.db";
const authToken = process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN;
if (process.env.VERCEL && url.startsWith("file:")) {
  // A file database can't persist on Vercel: every request could see an empty, different copy.
  throw new Error("No cloud database configured. Connect a Turso database (sets TURSO_DATABASE_URL / TURSO_AUTH_TOKEN).");
}

const client = globalForDb.__libsql ?? createClient({ url, authToken });

if (process.env.NODE_ENV !== "production") globalForDb.__libsql = client;

export const db = drizzle(client, { schema });
export { schema };
