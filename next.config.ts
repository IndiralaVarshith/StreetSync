import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// Only these outside services may be contacted by the page (maps, satellite imagery, Earth textures, address lookup).
const MAP_HOSTS = [
  "https://tiles.openfreemap.org",
  "https://tiles.maps.eox.at",
  "https://api.maptiler.com",
  "https://ibasemaps-api.arcgis.com",
  "https://nominatim.openstreetmap.org",
].join(" ");
// (NASA night-lights tiles are served from our own /api/earth route.)

const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${MAP_HOSTS}`,
  "font-src 'self' data:",
  `connect-src 'self' ${MAP_HOSTS}${dev ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
];

const nextConfig: NextConfig = {
  // Lets a production build run without touching the dev server's folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["@libsql/client"],
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // Friendly aliases so guessed URLs never dead-end.
  async redirects() {
    return [
      { source: "/user", destination: "/me", permanent: false },
      { source: "/users", destination: "/me", permanent: false },
      { source: "/profile", destination: "/me", permanent: false },
      { source: "/account", destination: "/me", permanent: false },
      { source: "/admin", destination: "/authority", permanent: false },
      { source: "/officials", destination: "/authority", permanent: false },
      { source: "/dashboard", destination: "/", permanent: false },
      { source: "/report", destination: "/report/new", permanent: false },
      { source: "/reports", destination: "/map", permanent: false },
      { source: "/power", destination: "/outages", permanent: false },
      { source: "/progress", destination: "/stats", permanent: false },
      { source: "/signin", destination: "/login", permanent: false },
      { source: "/register", destination: "/signup", permanent: false },
    ];
  },
};

export default nextConfig;
