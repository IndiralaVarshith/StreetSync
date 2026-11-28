"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed } from "lucide-react";
import { ErrorText, LoginPrompt } from "@/components/ui";
import { HELPER_SKILLS } from "@/lib/categories";
import { api, getPosition, reverseGeocode, useMe } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";

const GROUP_KEY = { home: "hp.g.home", repair: "hp.g.repair", responder: "hp.g.responder" } as const;

export default function NewHelperPage() {
  const router = useRouter();
  const { me, loading } = useMe();
  const { t } = useI18n();
  const L = labels(t);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    whatsapp: true,
    area: me?.area ?? "",
    languages: "",
    experienceYears: 0,
    about: "",
    availability: "available" as "available" | "busy" | "unavailable",
  });
  const [skills, setSkills] = useState<string[]>([]);
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function locate() {
    setErr("");
    try {
      const p = await getPosition();
      setPos(p);
      const g = await reverseGeocode(p[0], p[1]);
      if (g?.locality && !form.area) set("area", g.locality);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const { id } = await api<{ id: string }>("/api/helpers", "POST", {
        ...form,
        skills,
        consent,
        lat: pos?.[0] ?? null,
        lng: pos?.[1] ?? null,
      });
      router.push(`/helpers/${id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  if (loading) return <div className="p-8 text-sm text-forest/50">{t("c.loading")}</div>;
  if (!me)
    return (
      <div className="mx-auto max-w-lg p-4 pt-10">
        <LoginPrompt next="/helpers/new" />
      </div>
    );

  return (
    <form onSubmit={submit} className="card mx-auto my-4 max-w-2xl space-y-5 p-6 pb-8">
      <div>
        <h1 className="text-2xl font-extrabold">🧑‍🔧 {t("hp.addTitle")}</h1>
        <p className="text-sm text-forest/60">{t("hp.addSub")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">{t("hp.name")}</label>
          <input id="name" className="input" value={form.name} onChange={(e) => set("name", e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="phone">{t("hp.phone")}</label>
          <input id="phone" className="input" inputMode="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="98xxxxxxxx" required />
          <label className="mt-1 flex items-center gap-2 text-xs text-gray-600">
            <input type="checkbox" checked={form.whatsapp} onChange={(e) => set("whatsapp", e.target.checked)} /> {t("hp.onWhatsapp")}
          </label>
        </div>
      </div>

      <div>
        <p className="label">{t("hp.skills")}</p>
        {(Object.keys(GROUP_KEY) as (keyof typeof GROUP_KEY)[]).map((g) => (
          <div key={g} className="mb-2">
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-forest/40">{t(GROUP_KEY[g])}</p>
            <div className="flex flex-wrap gap-1.5">
              {HELPER_SKILLS.filter((s) => s.group === g).map((s) => {
                const on = skills.includes(s.key);
                return (
                  <button
                    type="button"
                    key={s.key}
                    onClick={() => setSkills((x) => (on ? x.filter((k) => k !== s.key) : [...x, s.key]))}
                    className={`chip ${on ? "border-brand-600 bg-brand-600 text-white" : "border-brand-900/10 bg-surface"}`}
                  >
                    {L.skill(s.key)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="area">{t("hp.area")}</label>
          <div className="flex gap-2">
            <input id="area" className="input" value={form.area} onChange={(e) => set("area", e.target.value)} placeholder="e.g. Madhapur" required />
            <button type="button" className="btn-outline shrink-0" onClick={locate} title="Use my location">
              <LocateFixed size={16} />
            </button>
          </div>
          {pos && <p className="mt-1 text-xs text-brand-700">📍 ✓</p>}
        </div>
        <div>
          <label className="label" htmlFor="langs">{t("hp.langs")}</label>
          <input id="langs" className="input" value={form.languages} onChange={(e) => set("languages", e.target.value)} placeholder="Telugu, Hindi" />
        </div>
        <div>
          <label className="label" htmlFor="exp">{t("hp.exp")}</label>
          <input id="exp" type="number" min={0} max={60} className="input" value={form.experienceYears} onChange={(e) => set("experienceYears", Number(e.target.value))} />
        </div>
        <div>
          <label className="label" htmlFor="avail">{t("hp.availability")}</label>
          <select id="avail" className="input" value={form.availability} onChange={(e) => set("availability", e.target.value as typeof form.availability)}>
            <option value="available">{t("hp.avail.available")}</option>
            <option value="busy">{t("hp.avail.busy")}</option>
            <option value="unavailable">{t("hp.avail.unavailable")}</option>
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="about">{t("hp.why")}</label>
        <textarea id="about" className="input min-h-20" value={form.about} onChange={(e) => set("about", e.target.value)} maxLength={500} placeholder="Punctual, honest, has worked in our building for 3 years…" />
      </div>

      <label className="flex items-start gap-2 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
        <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>{t("hp.consent")}</span>
      </label>

      <ErrorText>{err}</ErrorText>
      <button className="btn-primary w-full py-3" disabled={busy || !consent || !skills.length}>
        {busy ? t("login.wait") : t("hp.save")}
      </button>
    </form>
  );
}
