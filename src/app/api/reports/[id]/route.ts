import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { distanceMeters, handle, HttpError, json, requireUser } from "@/lib/api";
import { toPublic } from "@/lib/reports";
import { CATEGORY_MAP, RESPONDER_SKILLS } from "@/lib/categories";
import { alertText, emailEnabled } from "@/lib/mail";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireUser(); // also enforced by the proxy; kept as defence in depth
  const { id } = await params;
  const user = await getUser();
  const r = await db.query.reports.findFirst({ where: eq(schema.reports.id, id) });
  if (!r) throw new HttpError(404, "Report not found");
  if (r.hidden && user?.role !== "admin" && user?.id !== r.userId) throw new HttpError(404, "Report not found");

  const updates = await db
    .select({
      id: schema.updates.id,
      kind: schema.updates.kind,
      message: schema.updates.message,
      photoId: schema.updates.photoId,
      createdAt: schema.updates.createdAt,
      official: schema.updates.official,
      userName: schema.users.name,
    })
    .from(schema.updates)
    .leftJoin(schema.users, eq(schema.users.id, schema.updates.userId))
    .where(eq(schema.updates.reportId, id))
    .orderBy(asc(schema.updates.createdAt));

  const reporter = await db.query.users.findFirst({ where: eq(schema.users.id, r.userId), columns: { name: true } });

  const myVotes = user
    ? (
        await db
          .select({ kind: schema.votes.kind })
          .from(schema.votes)
          .where(and(eq(schema.votes.reportId, id), eq(schema.votes.userId, user.id)))
      ).map((v) => v.kind)
    : [];

  let responders: unknown[] = [];
  if (r.category === "animal") {
    const all = await db.select().from(schema.helpers).where(eq(schema.helpers.hidden, false));
    responders = all
      .filter((h) => h.skills.split(",").some((s) => RESPONDER_SKILLS.includes(s)))
      .map((h) => ({
        id: h.id,
        name: h.name,
        skills: h.skills.split(","),
        phone: h.phone,
        whatsapp: h.whatsapp,
        area: h.area,
        availability: h.availability,
        distance: h.lat != null && h.lng != null ? Math.round(distanceMeters(r.lat, r.lng, h.lat, h.lng)) : null,
      }))
      .sort((a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9))
      .slice(0, 6);
  }

  const depts = (await db.select().from(schema.departments)).filter((d) => d.categories.split(",").includes(r.category));
  const notes = await db.select().from(schema.notifications).where(eq(schema.notifications.reportId, id));
  const mail = alertText(r, "new");
  const departments = depts.map((d) => {
    const sent = notes.filter((n) => n.departmentId === d.id && n.status === "sent").sort((a, b) => b.createdAt - a.createdAt)[0];
    return {
      id: d.id,
      name: d.name,
      email: d.email,
      phone: d.phone,
      website: d.website,
      emailedAt: sent?.createdAt ?? null,
      mailto: d.email ? `mailto:${d.email}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}` : "",
    };
  });
  const slaHours = CATEGORY_MAP[r.category].slaHours;

  return json({
    departments,
    emailEnabled: emailEnabled(),
    dueAt: r.createdAt + slaHours * 3600_000,
    report: toPublic(r),
    reporterName: reporter?.name ?? "Neighbour",
    updates,
    myVotes,
    responders,
    canModerate: user?.role === "admin",
    canOfficial: user?.role === "admin" || (user?.role === "authority" && user.departments.some((d) => d.categories.includes(r.category))),
    isOwner: user?.id === r.userId,
  });
});
