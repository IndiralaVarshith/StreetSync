import "server-only";
import { eq, lt } from "drizzle-orm";
import { db, schema } from "./db";
import { HttpError } from "./api";

/** Client IP as seen by the hosting proxy (Vercel sets x-forwarded-for). */
export function clientIp(req: Request) {
  const xff = req.headers.get("x-forwarded-for");
  return (xff?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim().slice(0, 64);
}

/**
 * Fixed-window rate limit stored in the database, so it holds across server instances.
 * Throws 429 once `max` hits happen within `windowMs`.
 */
export async function rateLimit(key: string, max: number, windowMs: number, message = "Too many attempts. Please wait a few minutes and try again.") {
  const now = Date.now();
  const row = await db.query.rateLimits.findFirst({ where: eq(schema.rateLimits.key, key) });
  if (!row || row.resetAt <= now) {
    await db
      .insert(schema.rateLimits)
      .values({ key, count: 1, resetAt: now + windowMs })
      .onConflictDoUpdate({ target: schema.rateLimits.key, set: { count: 1, resetAt: now + windowMs } });
    // Occasionally clear out old windows.
    if (Math.random() < 0.02) await db.delete(schema.rateLimits).where(lt(schema.rateLimits.resetAt, now));
    return;
  }
  if (row.count >= max) throw new HttpError(429, message);
  await db.update(schema.rateLimits).set({ count: row.count + 1 }).where(eq(schema.rateLimits.key, key));
}

export async function clearLimit(key: string) {
  await db.delete(schema.rateLimits).where(eq(schema.rateLimits.key, key));
}
