import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { body, handle, HttpError, id as newId, json, requireUser } from "@/lib/api";
import { recount, toPublic } from "@/lib/reports";

const Input = z.object({
  kind: z.enum(["upvote", "confirm", "deny", "flag", "restored"]),
  on: z.boolean(),
});

const FLAG_HIDE_THRESHOLD = 3;
const RESTORE_THRESHOLD = 2;

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const user = await requireUser();
  const { kind, on } = await body(req, Input);
  const r = await db.query.reports.findFirst({ where: eq(schema.reports.id, id) });
  if (!r) throw new HttpError(404, "Report not found");
  if (r.status === "resolved" && kind !== "flag") throw new HttpError(400, "This report is already resolved");
  if (kind === "restored" && r.category !== "power") throw new HttpError(400, "Only power cuts can be marked restored");
  if (r.userId === user.id && (kind === "upvote" || kind === "deny" || kind === "flag" || kind === "confirm")) {
    throw new HttpError(400, "You can't vote on your own report");
  }

  const v = schema.votes;
  const mine = and(eq(v.reportId, id), eq(v.userId, user.id));
  const now = Date.now();

  if (on) {
    // "Still there" and "not there anymore" are mutually exclusive.
    if (kind === "confirm") await db.delete(v).where(and(mine, eq(v.kind, "deny")));
    if (kind === "deny") await db.delete(v).where(and(mine, eq(v.kind, "confirm")));
    await db.insert(v).values({ reportId: id, userId: user.id, kind, createdAt: now }).onConflictDoNothing();
  } else {
    await db.delete(v).where(and(mine, eq(v.kind, kind)));
  }

  let updated = await recount(id);
  if (!updated) throw new HttpError(404, "Report not found");

  const patch: Partial<typeof schema.reports.$inferInsert> = {};
  if (on && (kind === "confirm" || kind === "upvote")) patch.lastActivityAt = now;
  if (updated.flags >= FLAG_HIDE_THRESHOLD && !updated.hidden) patch.hidden = true;

  if (on && kind === "restored") {
    const isOwnerOrAdmin = user.id === r.userId || user.role === "admin";
    await db.insert(schema.updates).values({
      id: newId(),
      reportId: id,
      userId: user.id,
      kind: "restored",
      message: "Power is back here",
      createdAt: now,
    });
    patch.lastActivityAt = now;
    if (isOwnerOrAdmin || updated.restoredVotes >= RESTORE_THRESHOLD) {
      patch.status = "resolved";
      patch.resolvedAt = now;
    }
  }

  if (Object.keys(patch).length) {
    await db.update(schema.reports).set(patch).where(eq(schema.reports.id, id));
    updated = (await db.query.reports.findFirst({ where: eq(schema.reports.id, id) }))!;
  }

  const myVotes = (await db.select({ kind: v.kind }).from(v).where(mine)).map((x) => x.kind);
  return json({ report: toPublic(updated), myVotes });
});
