import "server-only";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db, schema } from "./db";

export type PhotoEntry = {
  id: string;
  reportId: string;
  reportTitle: string;
  category: string;
  locality: string;
  kind: "before" | "after" | "update";
  caption: string;
  official: boolean;
  uploader: string;
  createdAt: number;
};

/** Every photo attached to reports (the original, the "after" proof, and photos in updates), with who uploaded it. */
export async function photoEntries(opts: { reportId?: string; category?: string; limit?: number } = {}) {
  const where = [eq(schema.reports.hidden, false)];
  if (opts.reportId) where.push(eq(schema.reports.id, opts.reportId));
  if (opts.category) where.push(eq(schema.reports.category, opts.category as "flood"));
  const reports = await db.select().from(schema.reports).where(and(...where));
  if (!reports.length) return [];
  const byId = new Map(reports.map((r) => [r.id, r]));
  const ups = await db
    .select()
    .from(schema.updates)
    .where(and(isNotNull(schema.updates.photoId), inArray(schema.updates.reportId, [...byId.keys()])));

  const raw: { photoId: string; reportId: string; kind: PhotoEntry["kind"]; caption: string; official: boolean }[] = [];
  const seen = new Set<string>();
  const push = (x: (typeof raw)[number]) => {
    if (seen.has(x.photoId)) return;
    seen.add(x.photoId);
    raw.push(x);
  };
  for (const r of reports) if (r.photoId) push({ photoId: r.photoId, reportId: r.id, kind: "before", caption: r.description, official: false });
  for (const r of reports) if (r.afterPhotoId) {
    const u = ups.find((x) => x.photoId === r.afterPhotoId);
    push({ photoId: r.afterPhotoId, reportId: r.id, kind: "after", caption: u?.message ?? "", official: u?.official ?? false });
  }
  for (const u of ups) push({ photoId: u.photoId!, reportId: u.reportId, kind: "update", caption: u.message, official: u.official });
  if (!raw.length) return [];

  const meta = await db
    .select({ id: schema.photos.id, createdAt: schema.photos.createdAt, name: schema.users.name })
    .from(schema.photos)
    .leftJoin(schema.users, eq(schema.users.id, schema.photos.userId))
    .where(inArray(schema.photos.id, raw.map((x) => x.photoId)));
  const metaById = new Map(meta.map((m) => [m.id, m]));

  return raw
    .filter((x) => metaById.has(x.photoId))
    .map((x): PhotoEntry => {
      const r = byId.get(x.reportId)!;
      const m = metaById.get(x.photoId)!;
      return {
        id: x.photoId,
        reportId: r.id,
        reportTitle: r.title,
        category: r.category,
        locality: r.locality,
        kind: x.kind,
        caption: x.caption,
        official: x.official,
        uploader: m.name ?? "Neighbour",
        createdAt: m.createdAt,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, opts.limit ?? 200);
}
