import "server-only";
import { z } from "zod";
import { cookies } from "next/headers";
import { getUser, type SessionUser } from "./auth";
import { SESSION_COOKIE } from "./session";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (data: unknown, status = 200) => Response.json(data, { status });

/** Wraps a route handler with consistent error responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) {
        // Signed cookie but the account no longer exists: drop the cookie so the login screen works again.
        if (e.status === 401) {
          try {
            (await cookies()).delete(SESSION_COOKIE);
          } catch {
            /* not in a request scope */
          }
        }
        return json({ error: e.message }, e.status);
      }
      if (e instanceof z.ZodError) return json({ error: e.issues[0]?.message ?? "Invalid input" }, 400);
      console.error(e);
      return json({ error: "Something went wrong" }, 500);
    }
  };
}

export async function requireUser(): Promise<SessionUser> {
  const u = await getUser();
  if (!u) throw new HttpError(401, "Please log in first");
  return u;
}

/** Reads and validates a JSON body. Rejects oversized bodies before parsing them. */
export async function body<T extends z.ZodType>(req: Request, schema: T, maxBytes = 64_000): Promise<z.infer<T>> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new HttpError(413, "Request is too large");
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "Request is too large");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
  return schema.parse(data);
}

export const id = () => crypto.randomUUID();

export function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Rough lat/lng bounding box around a point (good enough for small radii). */
export function bbox(lat: number, lng: number, meters: number) {
  const dLat = meters / 111_320;
  const dLng = meters / (111_320 * Math.cos((lat * Math.PI) / 180));
  return { minLat: lat - dLat, maxLat: lat + dLat, minLng: lng - dLng, maxLng: lng + dLng };
}
