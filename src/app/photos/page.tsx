"use client";

import { useState } from "react";
import useSWR from "swr";
import PhotoGallery, { type Photo } from "@/components/PhotoGallery";
import { Empty, PageHeader } from "@/components/ui";
import { CATEGORIES, type Category } from "@/lib/categories";
import { fetcher } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";

export default function PhotosPage() {
  const { t } = useI18n();
  const L = labels(t);
  const [cat, setCat] = useState<Category | "">("");
  const { data } = useSWR<{ photos: Photo[] }>(`/api/photos${cat ? `?category=${cat}` : ""}`, fetcher, { keepPreviousData: true });
  const photos = data?.photos ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 pb-10">
      <PageHeader emoji="📸" title={t("ph.title")} sub={t("ph.sub")}>
        <span className="chip border-brand-200 bg-brand-50 text-brand-800">{t("ph.count", { n: photos.length })}</span>
      </PageHeader>
      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setCat("")} className={`chip ${cat === "" ? "border-deep bg-deep text-white" : "border-brand-900/10 bg-surface"}`}>
          {t("ph.all")}
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            onClick={() => setCat(c.key)}
            className={`chip ${cat === c.key ? "border-transparent text-white" : "border-brand-900/10 bg-surface"}`}
            style={cat === c.key ? { background: c.color } : undefined}
          >
            {c.emoji} {L.catShort(c.key)}
          </button>
        ))}
      </div>
      {!data ? (
        <p className="text-sm text-forest/50">{t("c.loading")}</p>
      ) : photos.length === 0 ? (
        <Empty title={t("ph.none")} emoji="📷" />
      ) : (
        <PhotoGallery photos={photos} showReport />
      )}
    </div>
  );
}
