import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { handle, HttpError, json, requireUser } from "@/lib/api";
import { CATEGORIES, CATEGORY_MAP, type Category } from "@/lib/categories";
import { toPublic } from "@/lib/reports";

/**
 * Work queue for officials: every open report their department handles,
 * ranked by urgency (danger, neighbour confirmations, how overdue it is).
 */
export const GET = handle(async () => {
  const user = await requireUser();
  if (user.role === "user") throw new HttpError(403, "Officials only");
  const cats: Category[] =
    user.role === "admin" ? CATEGORIES.map((c) => c.key) : [...new Set(user.departments.flatMap((d) => d.categories))] as Category[];
  if (!cats.length) return json({ reports: [], counts: { todo: 0, doing: 0, overdue: 0, done30: 0 }, categories: [] });

  const rows = await db
    .select()
    .from(schema.reports)
    .where(and(eq(schema.reports.hidden, false), inArray(schema.reports.category, cats)));

  const now = Date.now();
  const open = rows
    .filter((r) => r.status !== "resolved")
    .map((r) => {
      const dueAt = r.createdAt + CATEGORY_MAP[r.category].slaHours * 3600_000;
      const overdue = !r.sourceUrl && now > dueAt;
      const urgency = Math.round(
        r.severity * 20 + Math.min(r.confirms + r.upvotes, 15) * 3 + (overdue ? 25 + Math.min((now - dueAt) / 3600_000, 48) / 2 : 0) - r.denies * 5,
      );
      return { ...toPublic(r), dueAt, overdue, urgency };
    })
    .sort((a, b) => b.urgency - a.urgency);

  return json({
    reports: open,
    categories: cats,
    departments: user.departments,
    isAdmin: user.role === "admin",
    counts: {
      todo: open.filter((r) => r.status === "open").length,
      doing: open.filter((r) => r.status === "in_progress").length,
      overdue: open.filter((r) => r.overdue).length,
      done30: rows.filter((r) => r.status === "resolved" && (r.resolvedAt ?? 0) > now - 30 * 86400_000).length,
    },
  });
});
