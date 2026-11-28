/**
 * Session token helpers with no database access, so the request proxy can use them too.
 * Tokens are HS256 JWTs in an httpOnly, SameSite=Lax cookie.
 */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "ss_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days
const ISSUER = "streetsync";
const AUDIENCE = "streetsync-web";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set to a random value of at least 32 characters (openssl rand -base64 32)");
    }
    return new TextEncoder().encode("dev-only-insecure-secret-change-me-0123456789");
  }
  return new TextEncoder().encode(s);
}

export async function signSession(userId: string) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secret());
}

/** Returns the user id if the token is genuine and not expired. */
export async function verifySession(token: string | undefined): Promise<string | null> {
  if (!token || token.length > 2048) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function signPurpose(sub: string, purpose: "verify-email", ttl: string) {
  return new SignJWT({ purpose }).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setIssuer(ISSUER).setAudience(purpose).setExpirationTime(ttl).sign(secret());
}

export async function verifyPurpose(token: string, purpose: "verify-email") {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"], issuer: ISSUER, audience: purpose });
    return payload.purpose === purpose && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
