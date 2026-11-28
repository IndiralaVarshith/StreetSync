"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, ChevronLeft, ChevronRight, X } from "lucide-react";
import { CATEGORY_MAP, type Category } from "@/lib/categories";
import { photoUrl } from "@/lib/client";
import { useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/en";

export type Photo = {
  id: string;
  reportId: string;
  reportTitle: string;
  category: string;
  locality: string;
  kind: "before" | "after" | "update";
  caption: string;
  official: boolean;
  uploader: string;
  createdAt: number;
};

const KIND_STYLE = { before: "bg-rose-600", after: "bg-brand-600", update: "bg-sky-600" } as const;

/** Photo grid where every image says who uploaded it, with a full-screen viewer. */
export default function PhotoGallery({ photos, showReport = false, compact = false }: { photos: Photo[]; showReport?: boolean; compact?: boolean }) {
  const { t, timeAgo } = useI18n();
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback((d: number) => setOpen((i) => (i == null ? i : (i + d + photos.length) % photos.length)), [photos.length]);

  useEffect(() => {
    if (open == null) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.body.style.overflow = "";
    };
  }, [open, close, step]);

  const p = open != null ? photos[open] : null;

  return (
    <>
      <div className={`grid gap-2.5 ${compact ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"}`}>
        {photos.map((ph, i) => (
          <button
            key={ph.id}
            onClick={() => setOpen(i)}
            className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-stone-100 text-left shadow-soft"
            aria-label={`${ph.reportTitle}, ${t("ph.by", { name: ph.uploader })}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(ph.id)} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
            <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${KIND_STYLE[ph.kind]}`}>
              {t(`ph.kind.${ph.kind}` as DictKey)}
            </span>
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2 pt-6 text-white">
              <span className="flex items-center gap-1 truncate text-xs font-bold">
                {ph.official && <BadgeCheck size={12} className="shrink-0 text-sky-300" />}
                {ph.uploader}
              </span>
              {!compact && (
                <span className="block truncate text-[10px] text-white/75">
                  {showReport ? `${CATEGORY_MAP[ph.category as Category]?.emoji ?? ""} ${ph.reportTitle}` : timeAgo(ph.createdAt)}
                </span>
              )}
            </span>
          </button>
        ))}
      </div>

      {p && (
        <div className="fixed inset-0 z-[3000] flex animate-rise flex-col bg-black/92 backdrop-blur" role="dialog" aria-modal="true" onClick={close}>
          <div className="flex items-center justify-between p-4 text-white" onClick={(e) => e.stopPropagation()}>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-bold">
                {p.official && <BadgeCheck size={16} className="text-sky-300" />}
                {t("ph.by", { name: p.uploader })}
                <span className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${KIND_STYLE[p.kind]}`}>{t(`ph.kind.${p.kind}` as DictKey)}</span>
              </p>
              <p className="truncate text-sm text-white/65">
                {timeAgo(p.createdAt)} · {CATEGORY_MAP[p.category as Category]?.emoji} {p.reportTitle}
                {p.locality ? ` · ${p.locality}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-sm text-white/60">
                {open! + 1} / {photos.length}
              </span>
              <button onClick={close} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Close">
                <X size={20} />
              </button>
            </div>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-4" onClick={(e) => e.stopPropagation()}>
            {photos.length > 1 && (
              <button onClick={() => step(-1)} className="absolute left-4 z-10 grid h-12 w-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Previous">
                <ChevronLeft />
              </button>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(p.id)} alt={p.reportTitle} className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl" />
            {photos.length > 1 && (
              <button onClick={() => step(1)} className="absolute right-4 z-10 grid h-12 w-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Next">
                <ChevronRight />
              </button>
            )}
          </div>
          <div className="mx-auto w-full max-w-3xl p-4 text-center text-white" onClick={(e) => e.stopPropagation()}>
            {p.caption && <p className="mb-3 text-sm text-white/85">&ldquo;{p.caption}&rdquo;</p>}
            <Link href={`/reports/${p.reportId}`} className="btn bg-white text-black hover:bg-white/90" onClick={close}>
              {t("ph.open")} →
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
