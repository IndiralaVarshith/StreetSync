import bcrypt from "bcryptjs";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { body, handle, HttpError, id, json } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { sendVerificationEmail } from "@/lib/mail";

/** Plain text only: no tags, no control characters. */
const plain = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !/[<>\u0000-\u001f\u007f]/.test(s), "Please use letters, numbers and normal punctuation only");

const Input = z.object({
  name: plain(60).pipe(z.string().min(2, "Name is too short")),
  email: z.string().trim().toLowerCase().max(254).email("Enter a valid email"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .refine((p) => new TextEncoder().encode(p).length <= 72, "Password is too long (max 72 characters)")
    .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Use at least one letter and one number")
    .refine((p) => new Set(p).size >= 4, "Password is too simple"),
  area: plain(80).optional(),
});

export const POST = handle(async (req: Request) => {
  const input = await body(req, Input, 4_000);
  await rateLimit(`signup-ip:${clientIp(req)}`, 5, 60 * 60_000, "Too many new accounts from this network. Try again later.");
  const existing = await db.query.users.findFirst({ where: eq(schema.users.email, input.email) });
  if (existing) throw new HttpError(409, "An account with this email already exists. Log in instead.");
  const userId = id();
  await db.insert(schema.users).values({
    id: userId,
    name: input.name,
    email: input.email,
    passwordHash: await bcrypt.hash(input.password, 12),
    area: input.area || null,
    createdAt: Date.now(),
  });
  await sendVerificationEmail(userId, input.email, input.name);
  await createSession(userId);
  return json({ ok: true });
});
