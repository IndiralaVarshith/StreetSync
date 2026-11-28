/**
 * Session token helpers with no database access, so the request proxy can use them too.
 * Tokens are HS256 JWTs in an httpOnly, SameSite=Lax cookie.
 */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "ss_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days
const ISSUER = "streetsync";
const AUDIENCE = "streetsync-web";

let derived: Promise<Uint8Array> | null = null;

/**
 * Signing key. Prefers SESSION_SECRET (32+ random characters). If it isn't set in production,
 * a key is derived from the database auth token, which is already a long random server-only secret,
 * so a fresh deploy is secure without extra setup.
 */
async function secret(): Promise<Uint8Array> {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return new TextEncoder().encode(s);
  if (process.env.NODE_ENV !== "production") return new TextEncoder().encode("dev-only-insecure-secret-change-me-0123456789");
  const dbToken = process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN;
  if (!dbToken || dbToken.length < 32) {
    throw new Error("SESSION_SECRET must be set to a random value of at least 32 characters (openssl rand -base64 32)");
  }
  derived ??= crypto.subtle
    .digest("SHA-256", new TextEncoder().encode(`streetsync-session-key:${dbToken}`))
    .then((b) => new Uint8Array(b));
  return derived;
}

export async function signSession(userId: string) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(await secret());
}

/** Returns the user id if the token is genuine and not expired. */
export async function verifySession(token: string | undefined): Promise<string | null> {
  if (!token || token.length > 2048) return null;
  try {
    const { payload } = await jwtVerify(token, await secret(), { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function signPurpose(sub: string, purpose: "verify-email", ttl: string) {
  const key = await secret();
  return new SignJWT({ purpose }).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setIssuer(ISSUER).setAudience(purpose).setExpirationTime(ttl).sign(key);
}

export async function verifyPurpose(token: string, purpose: "verify-email") {
  try {
    const { payload } = await jwtVerify(token, await secret(), { algorithms: ["HS256"], issuer: ISSUER, audience: purpose });
    return payload.purpose === purpose && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
