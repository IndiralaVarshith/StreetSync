import { desc, gt, or, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { handle, HttpError, json, requireUser } from "@/lib/api";
import { toPublic } from "@/lib/reports";

export const GET = handle(async () => {
  const user = await requireUser();
  if (user.role !== "admin") throw new HttpError(403, "Moderators only");
  const rows = await db
    .select()
    .from(schema.reports)
    .where(or(gt(schema.reports.flags, 0), eq(schema.reports.hidden, true)))
    .orderBy(desc(schema.reports.flags))
    .limit(200);
  return json({ reports: rows.map(toPublic) });
});
