import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { body, handle, HttpError, json, requireUser } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

/** Admin: switch automatic alert emails on/off for a department. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const user = await requireUser();
  if (user.role !== "admin") throw new HttpError(403, "Only admins can change departments");
  const { notify } = await body(req, z.object({ notify: z.boolean() }));
  const d = await db.query.departments.findFirst({ where: eq(schema.departments.id, id) });
  if (!d) throw new HttpError(404, "Department not found");
  if (notify && !d.email) throw new HttpError(400, "This department has no email address");
  await db.update(schema.departments).set({ notify }).where(eq(schema.departments.id, id));
  return json({ ok: true });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  const user = await requireUser();
  if (user.role !== "admin") throw new HttpError(403, "Only admins can remove departments");
  await db.delete(schema.departments).where(eq(schema.departments.id, id));
  return json({ ok: true });
});
