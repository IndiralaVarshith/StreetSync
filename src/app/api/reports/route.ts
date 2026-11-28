import { z } from "zod";
import { and, eq, gt, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { body, handle, HttpError, id, json, requireUser } from "@/lib/api";
import { CATEGORY_MAP, type Category } from "@/lib/categories";
import { listReports, toPublic } from "@/lib/reports";
import { getUser } from "@/lib/auth";
import { notifyDepartments } from "@/lib/mail";

const CATS = ["flood", "streetlight", "power", "garbage", "animal"] as const;

export const GET = handle(async (req: NextRequest) => {
  await requireUser(); // also enforced by the proxy; kept as defence in depth
  const p = req.nextUrl.searchParams;
  const categories = (p.get("category") ?? "")
    .split(",")
    .filter((c): c is Category => (CATS as readonly string[]).includes(c));
  let bounds;
  const b = p.get("bounds")?.split(",").map(Number);
  if (b && b.length === 4 && b.every(Number.isFinite)) {
    bounds = { minLat: b[0], minLng: b[1], maxLat: b[2], maxLng: b[3] };
  }
  const mine = p.get("mine") === "1";
  const user = mine ? await getUser() : null;
  if (mine && !user) return json({ reports: [] });
  const reports = await listReports({
    categories,
    bounds,
    includeResolved: p.get("resolved") === "all" || mine,
    resolvedWithinDays: Number(p.get("resolvedDays") ?? 2),
    userId: user?.id,
  });
  return json({ reports });
});

const Input = z.object({
  category: z.enum(CATS),
  subtype: z.string().min(1),
  title: z.string().trim().min(4, "Add a short title (at least 4 characters)").max(100),
  description: z.string().trim().max(1000).default(""),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().trim().max(200).default(""),
  locality: z.string().trim().max(80).default(""),
  severity: z.number().int().min(1).max(3).default(2),
  photoId: z.string().uuid().nullable().optional(),
  feeder: z.string().trim().max(60).nullable().optional(),
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const input = await body(req, Input);
  const cat = CATEGORY_MAP[input.category];
  if (!cat.subtypes.some((s) => s.key === input.subtype)) throw new HttpError(400, "Pick a valid issue type");

  const [{ n }] = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.reports)
    .where(and(eq(schema.reports.userId, user.id), gt(schema.reports.createdAt, Date.now() - 3600_000)));
  if (n >= 15) throw new HttpError(429, "You've posted a lot of reports this hour. Please try again later.");

  if (input.photoId) {
    const photo = await db.query.photos.findFirst({ where: eq(schema.photos.id, input.photoId) });
    if (!photo || photo.userId !== user.id) throw new HttpError(400, "Photo not found");
  }

  const now = Date.now();
  const reportId = id();
  await db.insert(schema.reports).values({
    id: reportId,
    category: input.category,
    subtype: input.subtype,
    title: input.title,
    description: input.description,
    lat: input.lat,
    lng: input.lng,
    address: input.address,
    locality: input.locality,
    severity: input.severity,
    photoId: input.photoId ?? null,
    feeder: input.category === "power" ? input.feeder || null : null,
    userId: user.id,
    createdAt: now,
    lastActivityAt: now,
  });
  const row = await db.query.reports.findFirst({ where: eq(schema.reports.id, reportId) });
  await notifyDepartments(row!, "new");
  return json({ report: toPublic(row!) }, 201);
});
