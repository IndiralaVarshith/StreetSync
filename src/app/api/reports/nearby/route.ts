import type { NextRequest } from "next/server";
import { bbox, distanceMeters, handle, HttpError, json, requireUser } from "@/lib/api";
import { listReports } from "@/lib/reports";
import type { Category } from "@/lib/categories";

/** Finds open reports of the same kind close to a point, so people confirm instead of duplicating. */
export const GET = handle(async (req: NextRequest) => {
  await requireUser(); // also enforced by the proxy; kept as defence in depth
  const p = req.nextUrl.searchParams;
  const lat = Number(p.get("lat"));
  const lng = Number(p.get("lng"));
  const category = p.get("category") as Category | null;
  const radius = Math.min(Number(p.get("radius") ?? 80), 2000);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new HttpError(400, "lat/lng required");
  const rows = await listReports({
    categories: category ? [category] : undefined,
    bounds: bbox(lat, lng, radius),
  });
  const reports = rows
    .map((r) => ({ ...r, distance: Math.round(distanceMeters(lat, lng, r.lat, r.lng)) }))
    .filter((r) => r.distance <= radius && r.status !== "resolved")
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 10);
  return json({ reports });
});
