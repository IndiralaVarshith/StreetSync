"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { Phone, Plus, Search, ShieldCheck } from "lucide-react";
import { AVAIL, Empty, PageHeader } from "@/components/ui";
import { HELPER_SKILLS } from "@/lib/categories";
import { fetcher, waLink } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/en";
import type { Helper } from "@/lib/types";

const GROUPS = [
  { key: "", k: "hp.g.all", e: "✨" },
  { key: "home", k: "hp.g.home", e: "🏠" },
  { key: "repair", k: "hp.g.repair", e: "🔧" },
  { key: "responder", k: "hp.g.responder", e: "🐾" },
] as const;

const SKILL_EMOJI: Record<string, string> = {
  maid: "🧹", cook: "🍳", nanny: "🍼", elder_care: "🧓", driver: "🚗", plumber: "🚰", electrician: "💡",
  carpenter: "🪚", ac_repair: "❄️", painter: "🎨", animal_rescue: "🐕", vet: "🩺", ngo: "🚑",
};

export default function HelpersPage() {
  const { t } = useI18n();
  const L = labels(t);
  const [group, setGroup] = useState("");
  const [skill, setSkill] = useState("");
  const [availability, setAvailability] = useState("");
  const [q, setQ] = useState("");
  const params = new URLSearchParams();
  if (group) params.set("group", group);
  if (skill) params.set("skill", skill);
  if (availability) params.set("availability", availability);
  if (q.trim()) params.set("q", q.trim());
  const { data } = useSWR<{ helpers: Helper[]; signedIn: boolean }>(`/api/helpers?${params}`, fetcher, { keepPreviousData: true });
  const skills = HELPER_SKILLS.filter((s) => !group || s.group === group);

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 pb-10">
      <PageHeader emoji="🧑‍🔧" title={t("hp.title")} sub={t("hp.sub")}>
        <Link href="/helpers/new" className="btn-primary">
          <Plus size={16} /> {t("hp.add")}
        </Link>
      </PageHeader>

      <div className="flex flex-wrap gap-2">
        {GROUPS.map((g) => (
          <button
            key={g.key}
            onClick={() => {
              setGroup(g.key);
              setSkill("");
            }}
            className={`chip px-4 py-2 ${group === g.key ? "border-deep bg-deep text-white" : "border-brand-900/10 bg-surface"}`}
          >
            {g.e} {t(g.k)}
          </button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_220px_200px]">
        <label className="relative">
          <Search size={16} className="absolute left-4 top-3 text-forest/40" />
          <input className="input pl-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("hp.search")} />
        </label>
        <select className="input" value={skill} onChange={(e) => setSkill(e.target.value)} aria-label={t("hp.skills")}>
          <option value="">{t("hp.anySkill")}</option>
          {skills.map((s) => (
            <option key={s.key} value={s.key}>
              {SKILL_EMOJI[s.key]} {L.skill(s.key)}
            </option>
          ))}
        </select>
        <select className="input" value={availability} onChange={(e) => setAvailability(e.target.value)} aria-label={t("hp.availability")}>
          <option value="">{t("hp.anyAvail")}</option>
          <option value="available">{t("hp.avail.available")}</option>
          <option value="busy">{t("hp.avail.busy")}</option>
        </select>
      </div>

      {data && !data.signedIn && (
        <p className="rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900">
          🔒{" "}
          <Link href="/login?next=/helpers" className="font-bold underline">
            {t("nav.login")}
          </Link>{" "}
          · {t("hp.loginPhone")}
        </p>
      )}

      {!data ? (
        <p className="text-sm text-forest/50">{t("c.loading")}</p>
      ) : data.helpers.length === 0 ? (
        <Empty title={t("hp.none")} emoji="🔍" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.helpers.map((h) => (
            <div key={h.id} className="card flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
              <div className="flex items-start gap-3">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-100 to-sky-100 text-2xl">
                  {SKILL_EMOJI[h.skills[0]] ?? "🧑"}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/helpers/${h.id}`} className="block truncate text-lg font-extrabold hover:text-brand-700">
                    {h.name}
                  </Link>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-forest/65">
                    <span className={`h-2.5 w-2.5 rounded-full ${AVAIL[h.availability]}`} />
                    {t(`hp.avail.${h.availability}` as DictKey)}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {h.skills.map((s) => (
                  <span key={s} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-800">
                    {SKILL_EMOJI[s]} {L.skill(s)}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs text-forest/55">
                📍 {h.area}
                {h.experienceYears ? ` · ${t("hp.years", { n: h.experienceYears })}` : ""}
                {h.languages ? ` · 🗣 ${h.languages}` : ""}
              </p>
              {h.about && <p className="mt-2 line-clamp-2 text-sm italic text-forest/70">&ldquo;{h.about}&rdquo;</p>}
              <p className="mt-3 flex items-center gap-1.5 text-sm font-bold text-brand-700">
                <ShieldCheck size={16} /> {t("hp.recommended", { n: h.endorsements + 1 })}
              </p>
              <div className="mt-auto flex gap-2 pt-4">
                {h.phone ? (
                  <>
                    <a href={`tel:${h.phone}`} className="btn-primary flex-1">
                      <Phone size={15} /> {t("c.call")}
                    </a>
                    {h.whatsapp && (
                      <a href={waLink(h.phone, `Hi ${h.name}, StreetSync`)} target="_blank" rel="noreferrer" className="btn-outline flex-1">
                        {t("c.whatsapp")}
                      </a>
                    )}
                  </>
                ) : (
                  <Link href={`/helpers/${h.id}`} className="btn-outline flex-1">
                    {t("hp.view")}
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
