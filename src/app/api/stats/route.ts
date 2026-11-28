import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { handle, json, requireUser } from "@/lib/api";
import { CATEGORIES, CATEGORY_MAP, deriveState } from "@/lib/categories";

function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const GET = handle(async () => {
  await requireUser(); // also enforced by the proxy; kept as defence in depth
  const now = Date.now();
  const rows = await db.select().from(schema.reports).where(eq(schema.reports.hidden, false));

  const byCategory = CATEGORIES.map((c) => {
    const mine = rows.filter((r) => r.category === c.key);
    const open = mine.filter((r) => r.status !== "resolved");
    const activeOpen = open.filter((r) => deriveState(r, now) !== "stale" && deriveState(r, now) !== "disputed");
    const resolved30 = mine.filter((r) => r.status === "resolved" && r.resolvedAt && r.resolvedAt > now - 30 * 86400_000);
    const fixHours = mine
      .filter((r) => r.status === "resolved" && r.resolvedAt && r.resolvedAt > now - 90 * 86400_000)
      .map((r) => (r.resolvedAt! - r.createdAt) / 3600_000);
    const oldestOpen = open.reduce<number | null>((m, r) => (m == null || r.createdAt < m ? r.createdAt : m), null);
    return {
      category: c.key,
      open: open.length,
      active: activeOpen.length,
      resolved30: resolved30.length,
      medianFixHours: median(fixHours),
      oldestOpenDays: oldestOpen ? Math.floor((now - oldestOpen) / 86400_000) : null,
    };
  });

  const localityMap = new Map<string, { open: number; resolved: number }>();
  for (const r of rows) {
    const key = r.locality || "Unknown area";
    const e = localityMap.get(key) ?? { open: 0, resolved: 0 };
    if (r.status === "resolved") e.resolved++;
    else e.open++;
    localityMap.set(key, e);
  }
  const localities = [...localityMap.entries()]
    .map(([name, v]) => ({ name, ...v, fixRate: v.open + v.resolved ? v.resolved / (v.open + v.resolved) : 0 }))
    .sort((a, b) => b.open - a.open)
    .slice(0, 10);

  const days = 14;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const dayStart = start.getTime() - (days - 1) * 86400_000;
  const daily = Array.from({ length: days }, (_, i) => ({ day: dayStart + i * 86400_000, reported: 0, resolved: 0 }));
  for (const r of rows) {
    const i = Math.floor((r.createdAt - dayStart) / 86400_000);
    if (i >= 0 && i < days) daily[i].reported++;
    if (r.resolvedAt) {
      const j = Math.floor((r.resolvedAt - dayStart) / 86400_000);
      if (j >= 0 && j < days) daily[j].resolved++;
    }
  }

  const [{ users }] = await db.select({ users: sql<number>`count(*)` }).from(schema.users);
  const [{ helpers }] = await db
    .select({ helpers: sql<number>`count(*)` })
    .from(schema.helpers)
    .where(eq(schema.helpers.hidden, false));

  // Plain-language summary for the home dashboard.
  const live = rows.filter((r) => r.status !== "resolved" && ["active", "in_progress"].includes(deriveState(r, now)));
  const overdue = live.filter((r) => !r.sourceUrl && now > r.createdAt + CATEGORY_MAP[r.category].slaHours * 3600_000).length;
  const recent = rows.filter((r) => r.createdAt > now - 30 * 86400_000);
  const fixRate30 = recent.length ? recent.filter((r) => r.status === "resolved").length / recent.length : 1;
  const penalty = live.reduce((s, r) => s + [0, 1, 3, 5][r.severity], 0) + overdue * 1.5;
  const health = Math.max(5, Math.min(100, Math.round(88 - penalty + fixRate30 * 12)));
  const [{ neighbours }] = await db.select({
    neighbours: sql<number>`(select count(distinct user_id) from (select user_id from ${schema.reports} where created_at > ${now - 30 * 86400_000} union select user_id from ${schema.votes} where created_at > ${now - 30 * 86400_000}))`,
  }).from(sql`(select 1)`);
  const summary = {
    health,
    open: live.length,
    urgent: live.filter((r) => r.severity === 3).length,
    overdue,
    fixedWeek: rows.filter((r) => r.resolvedAt && r.resolvedAt > now - 7 * 86400_000).length,
    powerOut: live.filter((r) => r.category === "power").length,
    neighbours,
  };

  return json({
    summary,
    totals: {
      reports: rows.length,
      open: rows.filter((r) => r.status !== "resolved").length,
      resolved: rows.filter((r) => r.status === "resolved").length,
      users,
      helpers,
    },
    byCategory,
    localities,
    daily,
  });
});
