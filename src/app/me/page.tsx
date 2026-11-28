"use client";

import Link from "next/link";
import useSWR from "swr";
import { Empty, LoginPrompt, ReportCard } from "@/components/ui";
import { fetcher, useMe } from "@/lib/client";
import { useI18n } from "@/lib/i18n";
import type { Report } from "@/lib/types";

export default function MePage() {
  const { me, loading } = useMe();
  const { t } = useI18n();
  const { data } = useSWR<{ reports: Report[] }>(me ? "/api/reports?mine=1" : null, fetcher);

  if (loading) return <div className="p-8 text-sm text-forest/50">{t("c.loading")}</div>;
  if (!me)
    return (
      <div className="mx-auto max-w-lg p-4 pt-10">
        <LoginPrompt next="/me" />
      </div>
    );

  const reports = data?.reports ?? [];
  const fixed = reports.filter((r) => r.status === "resolved").length;

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 pb-10">
      <div className="rounded-[2rem] bg-gradient-to-br from-brand-600 to-deep p-6 text-white shadow-lift">
        <h1 className="text-2xl font-extrabold">{t("me.hi", { name: me.name.split(" ")[0] })}</h1>
        <p className="mt-1 text-white/80">{t("me.summary", { n: reports.length, m: fixed })}</p>
        <div className="mt-4 flex gap-3">
          <div className="rounded-2xl bg-white/15 px-4 py-2 text-center">
            <div className="text-2xl font-extrabold">{reports.length}</div>
            <div className="text-xs">📣</div>
          </div>
          <div className="rounded-2xl bg-white/15 px-4 py-2 text-center">
            <div className="text-2xl font-extrabold">{fixed}</div>
            <div className="text-xs">✅</div>
          </div>
        </div>
      </div>
      {!data ? (
        <p className="text-sm text-forest/50">{t("c.loading")}</p>
      ) : reports.length === 0 ? (
        <Empty title={t("me.none")}>
          <Link href="/report/new" className="font-bold text-brand-700">
            {t("me.first")} →
          </Link>
        </Empty>
      ) : (
        <div className="space-y-2.5">
          {reports.map((r) => (
            <ReportCard key={r.id} r={r} />
          ))}
        </div>
      )}
    </div>
  );
}
