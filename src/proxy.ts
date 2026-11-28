import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Runs before every request:
 *  1. Nothing opens without logging in. Pages redirect to /login, APIs answer 401.
 *  2. Cross-site form/fetch posts are refused (CSRF), even though the cookie is SameSite=Lax.
 * Every route handler still checks the session and role itself (defence in depth).
 */
const PUBLIC_PAGES = new Set(["/login", "/signup"]);
const PUBLIC_API = new Set(["/api/auth/login", "/api/auth/signup", "/api/auth/logout", "/api/auth/me", "/api/auth/verify"]);

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (isApi && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const site = req.headers.get("sec-fetch-site");
    if ((origin && origin !== req.nextUrl.origin) || site === "cross-site") {
      return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
    }
  }

  const userId = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (isApi) {
    // The Earth imagery is public (it's behind the login screen too).
    if (PUBLIC_API.has(pathname) || pathname.startsWith("/api/earth/") || userId) return NextResponse.next();
    return NextResponse.json({ error: "Please log in first" }, { status: 401 });
  }

  if (PUBLIC_PAGES.has(pathname)) {
    // Already logged in: skip the login screen.
    return userId ? NextResponse.redirect(new URL("/", req.url)) : NextResponse.next();
  }
  if (!userId) {
    const to = new URL("/login", req.url);
    if (pathname !== "/") to.searchParams.set("next", pathname + search);
    const res = NextResponse.redirect(to);
    // A stale or forged cookie is removed.
    if (req.cookies.has(SESSION_COOKIE)) res.cookies.delete(SESSION_COOKIE);
    return res;
  }
  return NextResponse.next();
}

export const config = {
  // Everything except Next's own assets and public static files.
  matcher: ["/((?!_next/static|_next/image|maplibre/|favicon.ico|icon.svg|manifest.webmanifest|robots.txt).*)"],
};
