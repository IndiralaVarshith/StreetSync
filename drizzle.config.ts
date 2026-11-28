import { defineConfig } from "drizzle-kit";

try {
  process.loadEnvFile();
} catch {
  /* no .env file: local SQLite defaults */
}

const url = process.env.DATABASE_URL ?? "file:local.db";

export default defineConfig({
  schema: "./src/lib/schema.ts",
  dialect: url.startsWith("file:") ? "sqlite" : "turso",
  dbCredentials: { url, authToken: process.env.DATABASE_AUTH_TOKEN },
});
