import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { body, handle, HttpError, json, requireUser } from "@/lib/api";

const Input = z.object({ hidden: z.boolean(), clearFlags: z.boolean().optional() });

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const user = await requireUser();
  if (user.role !== "admin") throw new HttpError(403, "Moderators only");
  const input = await body(req, Input);
  if (input.clearFlags) {
    await db
      .delete(schema.votes)
      .where(and(eq(schema.votes.reportId, id), eq(schema.votes.kind, "flag")));
  }
  await db
    .update(schema.reports)
    .set({ hidden: input.hidden, ...(input.clearFlags ? { flags: 0 } : {}) })
    .where(eq(schema.reports.id, id));
  return json({ ok: true });
});
