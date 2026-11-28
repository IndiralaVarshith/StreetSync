"use client";

import Link from "next/link";
import useSWR from "swr";
import { CategoryIcon, Empty, StateBadge } from "@/components/ui";
import { api, fetcher, timeAgo } from "@/lib/client";
import type { Report } from "@/lib/types";

export default function ModerationPage() {
  const { data, error, mutate } = useSWR<{ reports: Report[] }>("/api/moderation", fetcher);

  if (error) return <div className="p-8 text-center text-forest/65">{error.message}</div>;
  if (!data) return <div className="p-8 text-sm text-forest/55">Loading…</div>;

  async function act(id: string, hidden: boolean, clearFlags = false) {
    await api(`/api/reports/${id}/moderate`, "POST", { hidden, clearFlags });
    await mutate();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 pb-10">
      <div>
        <h1 className="text-xl font-semibold">Moderation queue</h1>
        <p className="text-sm text-forest/55">Reports flagged by neighbours. 3 flags hide a report automatically until you review it.</p>
      </div>
      {data.reports.length === 0 ? (
        <Empty title="Nothing to review" />
      ) : (
        data.reports.map((r) => (
          <div key={r.id} className="card flex items-center gap-3 p-3">
            <CategoryIcon category={r.category} />
            <div className="min-w-0 flex-1">
              <Link href={`/reports/${r.id}`} className="font-medium hover:underline">
                {r.title}
              </Link>
              <p className="flex flex-wrap items-center gap-2 text-xs text-forest/55">
                <StateBadge state={r.state} /> 🚩 {r.flags} flags · {timeAgo(r.createdAt)} {r.hidden && <b className="text-amber-700">Hidden</b>}
              </p>
            </div>
            {r.hidden ? (
              <button className="btn-outline" onClick={() => act(r.id, false, true)}>
                Restore
              </button>
            ) : (
              <>
                <button className="btn-ghost" onClick={() => act(r.id, false, true)}>
                  Dismiss flags
                </button>
                <button className="btn-outline text-red-600" onClick={() => act(r.id, true)}>
                  Hide
                </button>
              </>
            )}
          </div>
        ))
      )}
    </div>
  );
}
