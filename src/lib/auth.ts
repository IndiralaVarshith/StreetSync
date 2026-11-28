import "server-only";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession } from "./session";

export async function createSession(userId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  area: string | null;
  emailVerified: boolean;
  role: "user" | "admin" | "authority";
  /** Departments this user represents (officials only). */
  departments: { id: string; name: string; categories: string[] }[];
};

export async function getUser(): Promise<SessionUser | null> {
  const userId = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!userId) return null;
  const u = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!u) return null;
  const email = u.email.toLowerCase();
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  // Extra powers only for people who have PROVED they own the email address.
  // (Otherwise anyone could sign up as "commissioner@city.gov.in" and become an official.)
  const depts = u.emailVerified ? (await db.select().from(schema.departments)).filter((d) => d.email && d.email.toLowerCase() === email) : [];
  const isAdmin = u.role === "admin" || (u.emailVerified && admins.includes(email));
  const role = isAdmin ? "admin" : depts.length || (u.role === "authority" && u.emailVerified) ? "authority" : "user";
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    area: u.area,
    emailVerified: u.emailVerified,
    role,
    departments: depts.map((d) => ({ id: d.id, name: d.name, categories: d.categories.split(",") })),
  };
}
