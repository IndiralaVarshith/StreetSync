import bcrypt from "bcryptjs";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { body, handle, HttpError, json } from "@/lib/api";
import { clearLimit, clientIp, rateLimit } from "@/lib/ratelimit";

const Input = z.object({
  email: z.string().trim().toLowerCase().max(254).email("Enter a valid email"),
  password: z.string().min(1, "Enter your password").max(200),
});

// Compared against when the email doesn't exist, so the response time doesn't reveal which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomUUID(), 12);

export const POST = handle(async (req: Request) => {
  const input = await body(req, Input, 4_000);
  const ip = clientIp(req);
  // Brute-force protection: per network and per account.
  await rateLimit(`login-ip:${ip}`, 30, 15 * 60_000);
  await rateLimit(`login-acct:${input.email}`, 8, 15 * 60_000, "Too many wrong attempts for this account. Try again in 15 minutes.");

  const u = await db.query.users.findFirst({ where: eq(schema.users.email, input.email) });
  const ok = await bcrypt.compare(input.password, u?.passwordHash ?? DUMMY_HASH);
  if (!u || !ok) throw new HttpError(401, "Wrong email or password");

  await clearLimit(`login-acct:${input.email}`);
  await createSession(u.id);
  return json({ ok: true });
});
