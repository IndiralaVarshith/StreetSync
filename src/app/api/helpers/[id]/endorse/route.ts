import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { body, handle, HttpError, json, requireUser } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

async function recount(helperId: string) {
  const e = schema.endorsements;
  await db
    .update(schema.helpers)
    .set({ endorsements: sql`(select count(*) from ${e} where ${e.helperId} = ${helperId})` })
    .where(eq(schema.helpers.id, helperId));
}

const Input = z.object({ note: z.string().trim().max(300).default("") });

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const user = await requireUser();
  const h = await db.query.helpers.findFirst({ where: eq(schema.helpers.id, id) });
  if (!h || h.hidden) throw new HttpError(404, "Helper not found");
  if (h.addedBy === user.id) throw new HttpError(400, "You listed this helper, so your endorsement is already implied");
  const { note } = await body(req, Input);
  await db
    .insert(schema.endorsements)
    .values({ helperId: id, userId: user.id, note, createdAt: Date.now() })
    .onConflictDoUpdate({ target: [schema.endorsements.helperId, schema.endorsements.userId], set: { note } });
  await recount(id);
  return json({ ok: true });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  const user = await requireUser();
  await db
    .delete(schema.endorsements)
    .where(and(eq(schema.endorsements.helperId, id), eq(schema.endorsements.userId, user.id)));
  await recount(id);
  return json({ ok: true });
});
