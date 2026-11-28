"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, Building2, Camera, Home, LogOut, Map, Plus, Shield, User, Users, Zap } from "lucide-react";
import { api, useMe } from "@/lib/client";
import { useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/en";
import LanguageSwitcher from "./LanguageSwitcher";
import ThemeToggle from "./ThemeToggle";
import Logo from "./Logo";

const LINKS: { href: string; key: DictKey; icon: typeof Map; primary?: boolean }[] = [
  { href: "/", key: "nav.home", icon: Home },
  { href: "/map", key: "nav.map", icon: Map },
  { href: "/report/new", key: "nav.report", icon: Plus, primary: true },
  { href: "/outages", key: "nav.power", icon: Zap },
  { href: "/helpers", key: "nav.helpers", icon: Users },
  { href: "/photos", key: "nav.photos", icon: Camera },
  { href: "/stats", key: "nav.progress", icon: BarChart3 },
];

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const { me, mutate } = useMe();
  const { t } = useI18n();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const isOfficial = me?.role === "admin" || me?.role === "authority";

  async function logout() {
    await api("/api/auth/logout", "POST");
    await mutate();
    router.push("/login");
    router.refresh();
  }

  const mobile = LINKS.filter((l) => l.href !== "/stats" && l.href !== "/photos");
  // The login screen shows nothing but the planet and the form.
  if (path === "/login" || path === "/signup") return null;
  // On the home page the header floats over the live Earth.
  const onStage = path === "/";

  return (
    <>
      <header
        data-stage={onStage ? "" : undefined}
        className={
          onStage
            ? "fixed inset-x-0 top-0 z-[1500] bg-gradient-to-b from-black/60 via-black/25 to-transparent"
            : "sticky top-0 z-[1500] border-b border-line bg-surface/70 backdrop-blur-xl"
        }
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
          <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="StreetSync home">
            <Logo size={36} />
            <span className={`hidden text-lg font-extrabold tracking-tight sm:inline ${onStage ? "text-white" : "text-forest"}`}>
              Street<span className="text-brand-600">Sync</span>
            </span>
          </Link>
          <nav className="ml-3 hidden items-center gap-0.5 lg:flex">
            {LINKS.filter((l) => !l.primary).map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`ss-navlink whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition ${
                  active(l.href) ? "bg-brand-600 text-white shadow" : "text-forest/70 hover:bg-brand-50 hover:text-forest"
                }`}
              >
                {t(l.key)}
              </Link>
            ))}
            {isOfficial && (
              <Link
                href="/authority"
                className={`ss-navlink ml-1 flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition ${
                  active("/authority") ? "bg-deep text-white" : "text-forest/70 hover:bg-brand-50"
                }`}
              >
                <Building2 size={15} /> {t("nav.authority")}
              </Link>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <Link href="/report/new" className="btn-primary hidden whitespace-nowrap md:inline-flex">
              <Plus size={17} /> <span className="xl:hidden">{t("nav.report")}</span>
              <span className="hidden xl:inline">{t("nav.reportIssue")}</span>
            </Link>
            <ThemeToggle />
            <LanguageSwitcher />
            {me ? (
              <>
                {me.role === "admin" && (
                  <Link href="/moderation" className="btn-ghost hidden px-2.5 sm:inline-flex" title="Moderation">
                    <Shield size={17} />
                  </Link>
                )}
                {isOfficial && (
                  <Link href="/authority" className="btn-ghost px-2.5 lg:hidden" title={t("nav.authority")}>
                    <Building2 size={17} />
                  </Link>
                )}
                <Link href="/me" className="btn-ghost px-2.5" title={t("nav.myReports")}>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
                    {me.name.slice(0, 1).toUpperCase()}
                  </span>
                </Link>
                <button onClick={logout} className="btn-ghost hidden px-2.5 sm:inline-flex" title={t("nav.logout")}>
                  <LogOut size={17} />
                </button>
              </>
            ) : (
              <Link href={`/login?next=${encodeURIComponent(path)}`} className="btn-outline">
                <User size={16} /> {t("nav.login")}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom bar */}
      <nav
        className={`fixed inset-x-3 bottom-3 z-[1500] grid grid-cols-5 rounded-3xl border border-line px-1 py-1.5 shadow-lift md:hidden ${
          onStage ? "bg-surface" : "bg-surface/90 backdrop-blur-xl" /* no blur over the live globe: it would be re-blurred every frame */
        }`}
      >
        {mobile.map((l) => {
          const Icon = l.icon;
          const on = active(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`flex flex-col items-center gap-0.5 py-1 text-[10.5px] font-semibold ${on ? "text-brand-700" : "text-forest/55"}`}
            >
              {l.primary ? (
                <span className="-mt-7 grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-[#0c6e40] text-white shadow-lift ring-4 ring-surface">
                  <Icon size={26} />
                </span>
              ) : (
                <span className={`grid h-8 w-12 place-items-center rounded-full ${on ? "bg-brand-100" : ""}`}>
                  <Icon size={20} />
                </span>
              )}
              <span className="max-w-full truncate px-0.5">{t(l.key)}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
