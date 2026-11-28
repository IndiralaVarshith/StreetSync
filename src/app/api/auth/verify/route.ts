import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { verifyPurpose } from "@/lib/session";

/** Link from the verification email. Marks the email as proven, then sends the person home. */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const userId = token.length < 2048 ? await verifyPurpose(token, "verify-email") : null;
  const to = new URL(userId ? "/me?verified=1" : "/login?verify=failed", req.url);
  if (userId) await db.update(schema.users).set({ emailVerified: true }).where(eq(schema.users.id, userId));
  return Response.redirect(to, 303);
}
