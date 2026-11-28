import { defineConfig } from "drizzle-kit";

try {
  process.loadEnvFile();
} catch {
  /* no .env file: local SQLite defaults */
}

const url = process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "file:local.db";
const authToken = process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN;

export default defineConfig({
  schema: "./src/lib/schema.ts",
  dialect: url.startsWith("file:") ? "sqlite" : "turso",
  dbCredentials: { url, authToken },
});
