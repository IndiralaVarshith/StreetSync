"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { ArrowUp, BadgeCheck, Building2, Check, ExternalLink, Flag, Hammer, Mail, MapPin, MessageCircle, Navigation, Phone, RotateCcw, Share2, X, Zap } from "lucide-react";
import { MiniMap } from "@/components/map";
import PhotoInput from "@/components/PhotoInput";
import PhotoGallery, { type Photo } from "@/components/PhotoGallery";
import { CategoryIcon, ErrorText, SeverityBadge, StateBadge } from "@/components/ui";
import { CATEGORY_MAP } from "@/lib/categories";
import { api, fetcher, photoUrl, useMe, waLink } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/en";
import type { Report } from "@/lib/types";

type Detail = {
  report: Report;
  reporterName: string;
  updates: { id: string; kind: string; message: string; photoId: string | null; createdAt: number; official: boolean; userName: string | null }[];
  myVotes: string[];
  responders: { id: string; name: string; skills: string[]; phone: string; whatsapp: boolean; area: string; availability: string; distance: number | null }[];
  departments: { id: string; name: string; email: string; phone: string; website: string; emailedAt: number | null; mailto: string }[];
  emailEnabled: boolean;
  dueAt: number;
  canModerate: boolean;
  canOfficial: boolean;
  isOwner: boolean;
};

export default function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const search = useSearchParams();
  const { me } = useMe();
  const { t, timeAgo, duration } = useI18n();
  const L = labels(t);
  const { data, error, mutate: mutateDetail } = useSWR<Detail>(`/api/reports/${id}`, fetcher, { refreshInterval: 30000 });
  const { data: ph, mutate: mutatePhotos } = useSWR<{ photos: Photo[] }>(`/api/reports/${id}/photos`, fetcher);
  const mutate = async () => {
    await Promise.all([mutateDetail(), mutatePhotos()]);
  };
  const [mapBase, setMapBase] = useState<"satellite" | "streets">("satellite");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<null | "resolve" | "reopen" | "progress">(null);
  const [note, setNote] = useState("");
  const [notePhoto, setNotePhoto] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [commentPhoto, setCommentPhoto] = useState<string | null>(null);

  if (error) return <div className="mx-auto max-w-3xl p-8 text-center text-forest/60">{error.message}</div>;
  if (!data) return <div className="mx-auto max-w-3xl p-8 text-sm text-forest/50">{t("c.loading")}</div>;

  const { report: r, updates, myVotes, responders, departments } = data;
  const cat = CATEGORY_MAP[r.category];
  const voted = (k: string) => myVotes.includes(k);
  const isPower = r.category === "power";
  const resolved = r.status === "resolved";
  const now = Date.now();
  const overdue = !resolved && now > data.dueAt;

  async function run(fn: () => Promise<unknown>) {
    if (!me) {
      window.location.href = `/login?next=/reports/${id}`;
      return;
    }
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

  const vote = (kind: string) => run(() => api(`/api/reports/${id}/vote`, "POST", { kind, on: !voted(kind) }));
  const submitStatus = () =>
    run(async () => {
      const kind = mode === "resolve" ? "resolved" : mode === "reopen" ? "reopened" : "in_progress";
      await api(`/api/reports/${id}/updates`, "POST", { kind, message: note, photoId: notePhoto });
      setMode(null);
      setNote("");
      setNotePhoto(null);
    });
  const postComment = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api(`/api/reports/${id}/updates`, "POST", { kind: "comment", message: comment, photoId: commentPhoto });
      setComment("");
      setCommentPhoto(null);
    });
  };
  const moderate = (hidden: boolean, clearFlags = false) => run(() => api(`/api/reports/${id}/moderate`, "POST", { hidden, clearFlags }));

  async function share() {
    const url = window.location.href.split("?")[0];
    const text = `${cat.emoji} ${r.title}${r.address ? ` (${r.address})` : ""}. StreetSync: ${url}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: r.title, text, url });
        return;
      } catch {
        /* fall back to WhatsApp */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  const Btn = ({ k, icon: Icon, label, disabled }: { k: string; icon: typeof Check; label: string; disabled?: boolean }) => (
    <button
      className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-3 text-xs font-bold transition hover:-translate-y-0.5 disabled:opacity-40 ${
        voted(k) ? "border-brand-500 bg-brand-50 text-brand-800" : "border-transparent bg-surface shadow-soft"
      }`}
      onClick={() => vote(k)}
      disabled={busy || disabled}
    >
      <Icon size={22} />
      {label}
    </button>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 pb-10">
      {search.get("new") && (
        <div className="animate-rise rounded-3xl bg-gradient-to-r from-brand-500 to-[#0c6e40] p-4 text-white shadow-lift">🎉 {t("rd.posted")}</div>
      )}
      {r.hidden && <div className="rounded-3xl bg-amber-50 p-3 text-sm text-amber-900">{t("rd.hidden")}</div>}

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <header className="card p-5">
            <div className="flex gap-4">
              <CategoryIcon category={r.category} size={60} />
              <div className="min-w-0">
                <p className="text-sm font-bold" style={{ color: cat.color }}>
                  {L.cat(r.category)} · {L.sub(r.subtype)}
                </p>
                <h1 className="text-2xl font-extrabold leading-snug">{r.title}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-forest/60">
                  <StateBadge state={r.state} big />
                  <SeverityBadge severity={r.severity} />
                  <span>
                    {r.sourceUrl ? `📰 ${t("pop.source", { name: r.sourceName })}` : t("c.by", { name: data.reporterName })} · {timeAgo(r.createdAt)}
                  </span>
                </div>
              </div>
            </div>
            {/* Problems from a public source: say where it came from, no fix deadline */}
            {r.sourceUrl && (
              <div className="mt-4 rounded-2xl bg-sky-50 p-3 text-sm text-sky-950">
                <p className="font-bold">📰 {t("rd.sourceTitle")}</p>
                <p className="mt-1 leading-relaxed text-sky-900/80">{t("rd.sourceD")}</p>
                <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-semibold text-sky-700 underline">
                  {t("rd.readSource")}: {r.sourceName} <ExternalLink size={13} />
                </a>
              </div>
            )}
            {/* Deadline bar: easy to read for anyone */}
            {!resolved && !r.sourceUrl && (
              <div className={`mt-4 rounded-2xl p-3 text-sm font-semibold ${overdue ? "bg-orange-50 text-orange-800" : "bg-brand-50 text-brand-800"}`}>
                ⏱ {overdue ? t("rd.overdue", { t: duration(now - data.dueAt) }) : t("rd.dueIn", { t: duration(data.dueAt - now) })}
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface">
                  <div
                    className={`h-full rounded-full ${overdue ? "bg-orange-500" : "bg-brand-500"}`}
                    style={{ width: `${Math.min(100, ((now - r.createdAt) / (data.dueAt - r.createdAt)) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </header>

          {(r.photoId || r.afterPhotoId) && (
            <div className={`grid gap-3 ${r.photoId && r.afterPhotoId ? "grid-cols-2" : ""}`}>
              {r.photoId && (
                <figure className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoUrl(r.photoId)} alt="" className="max-h-96 w-full rounded-3xl object-cover shadow-soft" />
                  {r.afterPhotoId && <figcaption className="absolute left-3 top-3 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">{t("rd.before")}</figcaption>}
                </figure>
              )}
              {r.afterPhotoId && (
                <figure className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoUrl(r.afterPhotoId)} alt="" className="max-h-96 w-full rounded-3xl object-cover shadow-soft" />
                  <figcaption className="absolute left-3 top-3 rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white">✓ {t("rd.after")}</figcaption>
                </figure>
              )}
            </div>
          )}

          {r.description && <p className="card whitespace-pre-wrap p-5 text-forest/85">{r.description}</p>}

          {ph && ph.photos.length > 0 && (
            <section className="card p-5">
              <h2 className="mb-3 flex items-center justify-between text-lg font-extrabold">
                📸 {t("ph.count", { n: ph.photos.length })}
              </h2>
              <PhotoGallery photos={ph.photos} />
            </section>
          )}

          {isPower && (
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="card p-4">
                <p className="text-3xl font-extrabold text-rose-600">🏠 {r.confirms + 1}</p>
                <p className="text-xs font-semibold text-forest/60">{t("rd.homes")}</p>
              </div>
              <div className="card p-4">
                <p className="text-2xl font-extrabold">{duration((r.resolvedAt ?? now) - r.createdAt)}</p>
                <p className="text-xs font-semibold text-forest/60">{resolved ? t("rd.total") : t("rd.without")}</p>
              </div>
              <div className="card p-4">
                <p className="text-2xl font-extrabold">{r.feeder || "–"}</p>
                <p className="text-xs font-semibold text-forest/60">{t("rd.feeder")}</p>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="card space-y-3 p-4">
            {!resolved && (
              <div className={`grid gap-2 ${isPower ? "grid-cols-2" : "grid-cols-3"}`}>
                {isPower ? (
                  <>
                    <Btn k="confirm" icon={Zap} label={`${t("rd.mineToo")} (${r.confirms})`} disabled={data.isOwner} />
                    <Btn k="restored" icon={Check} label={`${t("rd.powerBack")} (${r.restoredVotes})`} disabled={voted("restored")} />
                  </>
                ) : (
                  <>
                    <Btn k="upvote" icon={ArrowUp} label={`${t("rd.important")} ${r.upvotes}`} disabled={data.isOwner} />
                    <Btn k="confirm" icon={Check} label={`${t("rd.still")} (${r.confirms})`} disabled={data.isOwner} />
                    <Btn k="deny" icon={X} label={`${t("rd.gone")} (${r.denies})`} disabled={data.isOwner} />
                  </>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {!resolved && !isPower && r.status === "open" && data.canOfficial && (
                <button className="btn-ghost" onClick={() => setMode(mode === "progress" ? null : "progress")}>
                  <Hammer size={16} /> {t("rd.workStarted")}
                </button>
              )}
              {!resolved && !isPower && (data.canOfficial || data.isOwner) && (
                <button className="btn-ghost" onClick={() => setMode(mode === "resolve" ? null : "resolve")}>
                  <Check size={16} /> {t("rd.markFixed")}
                </button>
              )}
              {resolved && (
                <button className="btn-ghost" onClick={() => setMode(mode === "reopen" ? null : "reopen")}>
                  <RotateCcw size={16} /> {t("rd.reopen")}
                </button>
              )}
              <button className="btn-ghost" onClick={share}>
                <Share2 size={16} /> {t("rd.share")}
              </button>
              <a className="btn-ghost" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`}>
                <Navigation size={16} /> {t("rd.directions")}
              </a>
              {!data.isOwner && (
                <button className={`btn-ghost ${voted("flag") ? "text-rose-600" : ""}`} onClick={() => vote("flag")} disabled={busy}>
                  <Flag size={16} /> {voted("flag") ? t("rd.flagged") : t("rd.fake")}
                </button>
              )}
            </div>
            {mode && (
              <div className="animate-rise space-y-2 rounded-2xl bg-brand-50/60 p-4">
                <p className="font-bold">{mode === "resolve" ? t("rd.markFixed") : mode === "reopen" ? t("rd.whyNot") : t("rd.workStarted")}</p>
                {mode === "resolve" && cat.resolveNeedsPhoto && <p className="text-xs text-forest/60">📸 {t("rd.afterNeeded")}</p>}
                <textarea className="input min-h-16" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("rd.note")} />
                {mode !== "progress" && <PhotoInput value={notePhoto} onChange={setNotePhoto} label={mode === "resolve" ? t("rd.afterPhoto") : undefined} />}
                <div className="flex gap-2">
                  <button className="btn-primary" disabled={busy} onClick={submitStatus}>
                    {t("c.submit")}
                  </button>
                  <button className="btn-ghost" onClick={() => setMode(null)}>
                    {t("c.cancel")}
                  </button>
                </div>
              </div>
            )}
            <ErrorText>{err}</ErrorText>
            {!me && (
              <p className="text-xs text-forest/60">
                <Link className="font-bold text-brand-700" href={`/login?next=/reports/${id}`}>
                  {t("nav.login")}
                </Link>{" "}
                · {t("rd.loginToAct")}
              </p>
            )}
          </div>

          {/* Timeline */}
          <section className="card p-5">
            <h2 className="mb-4 text-lg font-extrabold">{t("rd.updates")}</h2>
            <ol className="space-y-4 border-l-2 border-brand-100 pl-5">
              <li className="relative">
                <span className="absolute -left-[29px] top-0.5 grid h-4 w-4 place-items-center rounded-full bg-stone-400 ring-4 ring-surface" />
                <p className="text-sm">
                  <b>{data.reporterName}</b> {t("rd.k.reported")} · <span className="text-forest/50">{timeAgo(r.createdAt)}</span>
                </p>
              </li>
              {updates.map((u) => (
                <li key={u.id} className="relative">
                  <span
                    className={`absolute -left-[29px] top-0.5 h-4 w-4 rounded-full ring-4 ring-surface ${
                      u.kind === "resolved" || u.kind === "restored" ? "bg-brand-500" : u.kind === "reopened" ? "bg-rose-500" : u.official ? "bg-sky-600" : "bg-brand-300"
                    }`}
                  />
                  <p className="flex flex-wrap items-center gap-1.5 text-sm">
                    <b>{u.userName ?? "—"}</b>
                    {u.official && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                        <BadgeCheck size={12} /> {t("rd.official")}
                      </span>
                    )}
                    {t(`rd.k.${u.kind}` as DictKey)} · <span className="text-forest/50">{timeAgo(u.createdAt)}</span>
                  </p>
                  {u.message && (
                    <p className={`mt-1 whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${u.official ? "bg-sky-50 text-sky-950" : "bg-stone-50 text-forest/85"}`}>
                      {u.message}
                    </p>
                  )}
                  {u.photoId && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photoUrl(u.photoId)} alt="" className="mt-2 h-36 rounded-2xl object-cover" />
                  )}
                </li>
              ))}
            </ol>
            {me && (
              <form onSubmit={postComment} className="mt-5 space-y-2">
                <textarea className="input min-h-16" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("rd.addUpdate")} maxLength={1000} />
                <div className="flex flex-wrap items-center gap-2">
                  <button className="btn-primary" disabled={busy || (!comment.trim() && !commentPhoto)}>
                    <MessageCircle size={16} /> {t("rd.post")}
                  </button>
                  <PhotoInput value={commentPhoto} onChange={setCommentPhoto} />
                </div>
              </form>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <div className="card overflow-hidden">
            <div className="relative h-72">
              <MiniMap key={mapBase} report={r} base={mapBase} className="h-full w-full" />
              <div className="absolute left-2 top-2 z-10 flex rounded-full bg-surface/95 p-0.5 text-xs shadow-lift">
                {(["satellite", "streets"] as const).map((b) => (
                  <button key={b} onClick={() => setMapBase(b)} className={`rounded-full px-2.5 py-1 font-semibold ${mapBase === b ? "bg-deep text-white" : "text-forest/70"}`}>
                    {t(b === "satellite" ? "map.satellite" : "map.streets")}
                  </button>
                ))}
              </div>
            </div>
            <p className="flex gap-2 p-4 text-sm text-forest/75">
              <MapPin size={16} className="mt-0.5 shrink-0 text-brand-600" />
              <span className="min-w-0 flex-1">
                {r.address || "—"}
                <span className="mt-0.5 block font-mono text-[11px] text-forest/45">
                  {r.lat.toFixed(6)}, {r.lng.toFixed(6)}
                </span>
              </span>
            </p>
          </div>

          {/* Who is responsible */}
          <div className="card space-y-3 p-4">
            <h2 className="flex items-center gap-2 font-extrabold">
              <Building2 size={18} className="text-sky-700" /> {t("rd.authority")}
            </h2>
            {departments.length === 0 ? (
              <p className="text-sm text-forest/60">{t("rd.noDept")}</p>
            ) : (
              departments.map((d) => (
                <div key={d.id} className="rounded-2xl bg-sky-50/70 p-3">
                  <p className="font-bold text-sky-950">{d.name}</p>
                  {d.emailedAt && <p className="mt-0.5 text-xs text-sky-900/70">✅ {t("rd.emailed", { time: timeAgo(d.emailedAt) })}</p>}
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {d.phone && (
                      <a href={`tel:${d.phone.replace(/[^0-9+]/g, "")}`} className="btn-primary">
                        <Phone size={15} /> {t("rd.call")} {d.phone}
                      </a>
                    )}
                    {d.mailto && (
                      <a href={d.mailto} className="btn-outline">
                        <Mail size={15} /> {t("rd.emailYourself")}
                      </a>
                    )}
                    {d.website && (
                      <a href={d.website} target="_blank" rel="noopener noreferrer" className="btn-outline sm:col-span-2">
                        <ExternalLink size={15} /> {t("rd.portal")}
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {r.category === "animal" && (
            <div className="card p-4">
              <h2 className="font-extrabold">🐾 {t("rd.responders")}</h2>
              {responders.length === 0 ? (
                <p className="mt-2 text-sm text-forest/60">
                  {t("rd.noResponders")}{" "}
                  <Link href="/helpers/new" className="font-bold text-brand-700">
                    {t("rd.addResponder")}
                  </Link>
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {responders.map((h) => (
                    <li key={h.id} className="rounded-2xl bg-purple-50/60 p-3 text-sm">
                      <Link href={`/helpers/${h.id}`} className="font-bold hover:underline">
                        {h.name}
                      </Link>
                      <p className="text-xs text-forest/60">
                        {h.skills.map((s) => L.skill(s)).join(", ")}
                        {h.distance != null ? ` · ${t("c.km", { n: (h.distance / 1000).toFixed(1) })}` : ""}
                      </p>
                      {me && (
                        <div className="mt-2 flex gap-2">
                          <a href={`tel:${h.phone}`} className="btn-outline px-3 py-1 text-xs">
                            <Phone size={13} /> {t("c.call")}
                          </a>
                          {h.whatsapp && (
                            <a
                              href={waLink(h.phone, `${r.title} – ${r.address || `${r.lat},${r.lng}`} – ${typeof window !== "undefined" ? window.location.href : ""}`)}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-outline px-3 py-1 text-xs"
                            >
                              {t("c.whatsapp")}
                            </a>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="card p-4 text-sm text-forest/70">
            👥 {t("rd.neighbours", { n: r.confirms, m: r.denies })}
          </div>

          {data.canModerate && (
            <div className="card space-y-2 p-4">
              <p className="font-bold">🛡️ Moderation · {r.flags} 🚩</p>
              {r.hidden ? (
                <button className="btn-outline" onClick={() => moderate(false, true)} disabled={busy}>
                  Restore & clear flags
                </button>
              ) : (
                <button className="btn-outline text-rose-600" onClick={() => moderate(true)} disabled={busy}>
                  Hide report
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
