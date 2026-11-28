import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { body, handle, HttpError, json, requireUser } from "@/lib/api";
import { toPublicHelper } from "@/lib/helpers";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  await requireUser(); // also enforced by the proxy; kept as defence in depth
  const { id } = await params;
  const user = await getUser();
  const h = await db.query.helpers.findFirst({ where: eq(schema.helpers.id, id) });
  if (!h || (h.hidden && user?.role !== "admin")) throw new HttpError(404, "Helper not found");

  const endorsements = await db
    .select({
      userId: schema.endorsements.userId,
      note: schema.endorsements.note,
      createdAt: schema.endorsements.createdAt,
      name: schema.users.name,
      area: schema.users.area,
    })
    .from(schema.endorsements)
    .leftJoin(schema.users, eq(schema.users.id, schema.endorsements.userId))
    .where(eq(schema.endorsements.helperId, id))
    .orderBy(desc(schema.endorsements.createdAt));

  const adder = await db.query.users.findFirst({ where: eq(schema.users.id, h.addedBy), columns: { name: true } });

  return json({
    helper: toPublicHelper(h, !!user),
    addedByName: adder?.name ?? "A neighbour",
    endorsements: endorsements.map(({ userId, ...e }) => ({ ...e, mine: userId === user?.id })),
    canEdit: !!user && (user.id === h.addedBy || user.role === "admin"),
    canEndorse: !!user && user.id !== h.addedBy,
  });
});

const Patch = z.object({
  availability: z.enum(["available", "busy", "unavailable"]).optional(),
  about: z.string().trim().max(500).optional(),
  area: z.string().trim().min(2).max(80).optional(),
  languages: z.string().trim().max(80).optional(),
  hidden: z.boolean().optional(),
});

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const user = await requireUser();
  const h = await db.query.helpers.findFirst({ where: eq(schema.helpers.id, id) });
  if (!h) throw new HttpError(404, "Helper not found");
  if (user.id !== h.addedBy && user.role !== "admin") throw new HttpError(403, "Only the person who listed this helper can edit it");
  const input = await body(req, Patch);
  await db.update(schema.helpers).set({ ...input, updatedAt: Date.now() }).where(eq(schema.helpers.id, id));
  return json({ ok: true });
});
