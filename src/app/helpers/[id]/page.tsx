"use client";

import { use, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { Phone, ShieldCheck } from "lucide-react";
import { AVAIL, ErrorText } from "@/components/ui";
import { labels, useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/en";
import { api, fetcher, useMe, waLink } from "@/lib/client";
import type { Helper } from "@/lib/types";

type Detail = {
  helper: Helper;
  addedByName: string;
  endorsements: { note: string; createdAt: number; name: string | null; area: string | null; mine: boolean }[];
  canEdit: boolean;
  canEndorse: boolean;
};

export default function HelperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { me } = useMe();
  const { t, timeAgo } = useI18n();
  const L = labels(t);
  const { data, error, mutate } = useSWR<Detail>(`/api/helpers/${id}`, fetcher);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (error) return <div className="p-8 text-center text-forest/60">{error.message}</div>;
  if (!data) return <div className="p-8 text-sm text-forest/50">{t("c.loading")}</div>;
  const { helper: h } = data;
  const mine = data.endorsements.find((e) => e.mine);

  async function run(fn: () => Promise<unknown>) {
    setErr("");
    setBusy(true);
    try {
      await fn();
      await mutate();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-4 pb-10">
      <Link href="/helpers" className="text-sm text-brand-600">
        ← {t("hp.allHelpers")}
      </Link>
      <div className="card space-y-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{h.name}</h1>
            <p className="text-sm text-forest/55">
              {h.area}
              {h.experienceYears ? ` · ${t("hp.years", { n: h.experienceYears })}` : ""}
              {h.languages ? ` · 🗣 ${h.languages}` : ""}
            </p>
          </div>
          <span className="flex items-center gap-1.5 text-sm text-forest/65">
            <span className={`h-2.5 w-2.5 rounded-full ${AVAIL[h.availability]}`} />
            {t(`hp.avail.${h.availability}` as DictKey)}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {h.skills.map((s) => (
            <span key={s} className="rounded-full bg-gray-100 px-2.5 py-0.5 text-sm text-forest/80">
              {L.skill(s)}
            </span>
          ))}
        </div>
        {h.about && <p className="text-forest/80">&ldquo;{h.about}&rdquo; <span className="text-sm text-forest/50">· {data.addedByName}</span></p>}
        {h.phone ? (
          <div className="flex gap-2">
            <a href={`tel:${h.phone}`} className="btn-primary">
              <Phone size={16} /> {t("c.call")} {h.phone}
            </a>
            {h.whatsapp && (
              <a href={waLink(h.phone, `Hi ${h.name}, I found you on StreetSync.`)} target="_blank" rel="noreferrer" className="btn-outline">
                {t("c.whatsapp")}
              </a>
            )}
          </div>
        ) : (
          <Link href={`/login?next=/helpers/${id}`} className="btn-outline">
            {t("hp.loginPhone")}
          </Link>
        )}
        {data.canEdit && (
          <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 text-sm">
            <span className="text-forest/60">{t("hp.setAvail")}</span>
            {(["available", "busy", "unavailable"] as const).map((a) => (
              <button
                key={a}
                className={`btn-outline px-2.5 py-1 text-xs ${h.availability === a ? "btn-on" : ""}`}
                disabled={busy}
                onClick={() => run(() => api(`/api/helpers/${id}`, "PATCH", { availability: a }))}
              >
                {t(`hp.avail.${a}` as DictKey)}
              </button>
            ))}
            <button
              className="btn-ghost px-2.5 py-1 text-xs text-red-600"
              disabled={busy}
              onClick={() => {
                if (confirm("Remove this listing? Do this if the helper asked to be taken down.")) {
                  run(async () => {
                    await api(`/api/helpers/${id}`, "PATCH", { hidden: true });
                    window.location.href = "/helpers";
                  });
                }
              }}
            >
              {t("hp.remove")}
            </button>
          </div>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck size={18} className="text-brand-600" /> {t("hp.recommended", { n: h.endorsements + 1 })}
        </h2>
        <ul className="space-y-2">
          <li className="card p-3 text-sm">
            <b>{t("hp.listedBy", { name: data.addedByName })}</b> <span className="text-forest/50">· {timeAgo(h.createdAt)}</span>
          </li>
          {data.endorsements.map((e, i) => (
            <li key={i} className="card p-3 text-sm">
              <b>{e.name ?? "Neighbour"}</b>
              {e.area && <span className="text-forest/55"> from {e.area}</span>} <span className="text-forest/55">· {timeAgo(e.createdAt)}</span>
              {e.note && <p className="mt-1 text-forest/80">{e.note}</p>}
            </li>
          ))}
        </ul>

        {me && data.canEndorse && (
          <div className="card space-y-2 p-4">
            <p className="text-sm font-medium">{mine ? t("hp.endorsed") : t("hp.endorseTitle")}</p>
            <textarea
              className="input min-h-16"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={mine?.note || "e.g. Fixed our wiring quickly, fair price"}
              maxLength={300}
            />
            <div className="flex gap-2">
              <button className="btn-primary" disabled={busy} onClick={() => run(async () => { await api(`/api/helpers/${id}/endorse`, "POST", { note }); setNote(""); })}>
                {mine ? t("hp.update") : t("hp.endorse")}
              </button>
              {mine && (
                <button className="btn-ghost" disabled={busy} onClick={() => run(() => api(`/api/helpers/${id}/endorse`, "DELETE"))}>
                  {t("hp.withdraw")}
                </button>
              )}
            </div>
          </div>
        )}
        {!me && (
          <p className="text-sm text-forest/55">
            <Link href={`/login?next=/helpers/${id}`} className="font-bold text-brand-700">{t("nav.login")}</Link> · {t("hp.endorseTitle")}
          </p>
        )}
        <ErrorText>{err}</ErrorText>
      </section>
    </div>
  );
}
