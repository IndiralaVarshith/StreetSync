import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { body, handle, HttpError, id as newId, json, requireUser } from "@/lib/api";
import { CATEGORY_MAP } from "@/lib/categories";
import { toPublic } from "@/lib/reports";
import { notifyDepartments } from "@/lib/mail";
import { rateLimit } from "@/lib/ratelimit";

const Input = z.object({
  kind: z.enum(["comment", "in_progress", "resolved", "reopened"]),
  message: z.string().trim().max(1000).default(""),
  photoId: z.string().uuid().nullable().optional(),
});

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const user = await requireUser();
  const input = await body(req, Input);
  await rateLimit(`updates:${user.id}`, 40, 60 * 60_000, "You've posted a lot of updates this hour. Please try again later.");
  const r = await db.query.reports.findFirst({ where: eq(schema.reports.id, id) });
  if (!r || r.hidden) throw new HttpError(404, "Report not found");

  // Updates from the responsible department (or an admin) carry an "Official" badge.
  const official =
    user.role === "admin" || (user.role === "authority" && user.departments.some((d) => d.categories.includes(r.category)));
  if (input.kind === "in_progress" && !official) throw new HttpError(403, "Only the responsible department can mark work as started");
  if (input.kind === "resolved" && !official && r.userId !== user.id) {
    throw new HttpError(403, "Only the person who reported it or the responsible department can mark it fixed. Tap \"It's gone\" instead.");
  }

  if (input.photoId) {
    const photo = await db.query.photos.findFirst({ where: eq(schema.photos.id, input.photoId) });
    if (!photo || photo.userId !== user.id) throw new HttpError(400, "Photo not found");
  }

  const now = Date.now();
  const patch: Partial<typeof schema.reports.$inferInsert> = { lastActivityAt: now };
  let kind: "comment" | "status" | "resolved" | "reopened" = "comment";
  let message = input.message;

  switch (input.kind) {
    case "comment":
      if (!message && !input.photoId) throw new HttpError(400, "Write something or add a photo");
      break;
    case "in_progress":
      if (r.status !== "open") throw new HttpError(400, "Report is not open");
      patch.status = "in_progress";
      kind = "status";
      message = message || "Work has started on this";
      break;
    case "resolved":
      if (r.status === "resolved") throw new HttpError(400, "Already resolved");
      if (CATEGORY_MAP[r.category].resolveNeedsPhoto && !input.photoId) {
        throw new HttpError(400, "Add an 'after' photo showing the spot is clean");
      }
      patch.status = "resolved";
      patch.resolvedAt = now;
      if (input.photoId) patch.afterPhotoId = input.photoId;
      kind = "resolved";
      message = message || "Marked as fixed";
      break;
    case "reopened":
      if (r.status !== "resolved") throw new HttpError(400, "Report is not resolved");
      if (!message) throw new HttpError(400, "Say why it's not fixed");
      patch.status = "open";
      patch.resolvedAt = null;
      patch.afterPhotoId = null;
      kind = "reopened";
      // Old "power is back" votes no longer apply.
      if (r.category === "power") {
        await db.delete(schema.votes).where(eq(schema.votes.reportId, id));
        patch.restoredVotes = 0;
        patch.confirms = 0;
        patch.denies = 0;
        patch.upvotes = 0;
      }
      break;
  }

  await db.insert(schema.updates).values({
    id: newId(),
    reportId: id,
    userId: user.id,
    kind,
    message,
    photoId: input.photoId ?? null,
    official,
    createdAt: now,
  });
  await db.update(schema.reports).set(patch).where(eq(schema.reports.id, id));
  const updated = await db.query.reports.findFirst({ where: eq(schema.reports.id, id) });
  if (input.kind === "reopened") await notifyDepartments(updated!, "reopened");
  return json({ report: toPublic(updated!) });
});
