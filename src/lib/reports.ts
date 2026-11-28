import "server-only";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { deriveState, type Category } from "./categories";

export type ReportRow = typeof schema.reports.$inferSelect;

export function toPublic(r: ReportRow) {
  return {
    id: r.id,
    category: r.category,
    subtype: r.subtype,
    title: r.title,
    description: r.description,
    lat: r.lat,
    lng: r.lng,
    address: r.address,
    locality: r.locality,
    severity: r.severity,
    status: r.status,
    hidden: r.hidden,
    state: deriveState(r),
    photoId: r.photoId,
    afterPhotoId: r.afterPhotoId,
    sourceName: r.sourceName,
    sourceUrl: r.sourceUrl,
    feeder: r.feeder,
    userId: r.userId,
    upvotes: r.upvotes,
    confirms: r.confirms,
    denies: r.denies,
    flags: r.flags,
    restoredVotes: r.restoredVotes,
    createdAt: r.createdAt,
    lastActivityAt: r.lastActivityAt,
    resolvedAt: r.resolvedAt,
  };
}
export type PublicReport = ReturnType<typeof toPublic>;

export async function listReports(opts: {
  categories?: Category[];
  includeResolved?: boolean;
  resolvedWithinDays?: number;
  bounds?: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  userId?: string;
  limit?: number;
}) {
  const where = [eq(schema.reports.hidden, false)];
  if (opts.categories?.length) where.push(inArray(schema.reports.category, opts.categories));
  if (opts.userId) where.push(eq(schema.reports.userId, opts.userId));
  if (opts.bounds) {
    where.push(
      gte(schema.reports.lat, opts.bounds.minLat),
      lte(schema.reports.lat, opts.bounds.maxLat),
      gte(schema.reports.lng, opts.bounds.minLng),
      lte(schema.reports.lng, opts.bounds.maxLng),
    );
  }
  if (!opts.includeResolved) {
    const since = Date.now() - (opts.resolvedWithinDays ?? 0) * 86400_000;
    where.push(sql`(${schema.reports.status} != 'resolved' OR ${schema.reports.resolvedAt} >= ${since})`);
  }
  const rows = await db
    .select()
    .from(schema.reports)
    .where(and(...where))
    .orderBy(desc(schema.reports.lastActivityAt))
    .limit(opts.limit ?? 500);
  // Who reported each one (shown on map hover cards; only logged-in users can see this).
  const ids = [...new Set(rows.map((r) => r.userId))];
  const names = new Map(
    ids.length ? (await db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(inArray(schema.users.id, ids))).map((u) => [u.id, u.name]) : [],
  );
  return rows.map((r) => ({ ...toPublic(r), reporterName: names.get(r.userId) ?? "Neighbour" }));
}

/** Recomputes the cached vote counters on a report from the votes table. */
export async function recount(reportId: string) {
  const v = schema.votes;
  const c = (kind: string) =>
    sql<number>`(select count(*) from ${v} where ${v.reportId} = ${reportId} and ${v.kind} = ${kind})`;
  await db
    .update(schema.reports)
    .set({
      upvotes: c("upvote"),
      confirms: c("confirm"),
      denies: c("deny"),
      flags: c("flag"),
      restoredVotes: c("restored"),
    })
    .where(eq(schema.reports.id, reportId));
  return db.query.reports.findFirst({ where: eq(schema.reports.id, reportId) });
}
