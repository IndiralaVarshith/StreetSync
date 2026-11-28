"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock } from "lucide-react";
import { api, useMe } from "@/lib/client";
import { useI18n } from "@/lib/i18n";
import Logo from "./Logo";
import LanguageSwitcher from "./LanguageSwitcher";
import SpaceBackdrop from "./SpaceBackdrop";

/** Only same-site paths are allowed as a post-login destination (no open redirects). */
function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return "/";
  if (raw.startsWith("/login") || raw.startsWith("/signup") || raw.startsWith("/api/")) return "/";
  return raw;
}

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { mutate } = useMe();
  const { t } = useI18n();
  const [form, setForm] = useState({ name: "", email: "", password: "", area: "" });
  const [err, setErr] = useState(params.get("verify") === "failed" ? t("login.verifyFailed") : "");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      await api(`/api/auth/${mode}`, "POST", mode === "login" ? { email: form.email, password: form.password } : form);
      await mutate();
      router.replace(next);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const other = mode === "login" ? "signup" : "login";
  const q = next !== "/" ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <div className="fixed inset-0 overflow-y-auto text-white">
      <SpaceBackdrop />
      <div className="relative z-10 flex min-h-full flex-col">
        <div className="flex items-center justify-between p-4 sm:p-6">
          <div className="flex items-center gap-2.5">
            <Logo size={36} />
            <span className="text-lg font-extrabold tracking-tight">
              Street<span className="text-emerald-300">Sync</span>
            </span>
          </div>
          <div className="[&_button]:border-white/20 [&_button]:bg-white/10 [&_button]:text-white">
            <LanguageSwitcher />
          </div>
        </div>

        <div className="flex flex-1 items-start justify-center px-4 pb-10 pt-[4vh] sm:items-center sm:pt-0 lg:justify-end lg:pr-[8vw]">
          <form
            onSubmit={submit}
            className="w-full max-w-sm space-y-4 rounded-[28px] border border-white/15 bg-slate-950/80 p-7 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]"
            noValidate={false}
          >
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-300/90">
                <Lock size={12} /> {t("login.secure")}
              </p>
              <h1 className="mt-2 text-2xl font-extrabold">{mode === "login" ? t("login.welcome") : t("login.join")}</h1>
              <p className="mt-1 text-sm text-white/70">{mode === "login" ? t("login.secureD") : t("login.joinD")}</p>
            </div>

            {mode === "signup" && (
              <>
                <Field id="name" label={t("login.name")}>
                  <input id="name" className="ss-auth-input" value={form.name} onChange={set("name")} required minLength={2} maxLength={60} autoComplete="name" />
                </Field>
                <Field id="area" label={t("login.area")}>
                  <input id="area" className="ss-auth-input" value={form.area} onChange={set("area")} maxLength={80} placeholder="e.g. Kondapur" />
                </Field>
              </>
            )}
            <Field id="email" label={t("login.email")}>
              <input
                id="email"
                type="email"
                className="ss-auth-input"
                value={form.email}
                onChange={set("email")}
                required
                maxLength={254}
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
              />
            </Field>
            <Field id="password" label={t("login.password")}>
              <div className="relative">
                <input
                  id="password"
                  type={show ? "text" : "password"}
                  className="ss-auth-input pr-12"
                  value={form.password}
                  onChange={set("password")}
                  required
                  minLength={mode === "signup" ? 8 : 1}
                  maxLength={mode === "signup" ? 72 : 200}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute inset-y-0 right-1 my-auto grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:text-slate-900"
                  aria-label={show ? t("login.hide") : t("login.show")}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </Field>

            {err && (
              <p role="alert" className="rounded-xl border border-rose-300/30 bg-rose-500/15 px-3 py-2 text-sm font-medium text-rose-100">
                {err}
              </p>
            )}
            <button className="btn w-full bg-gradient-to-br from-emerald-400 to-emerald-700 py-3 text-base font-extrabold text-white shadow-lg hover:brightness-110 disabled:opacity-60" disabled={busy}>
              {busy ? t("login.wait") : mode === "login" ? t("login.btn") : t("login.create")}
            </button>
            <p className="text-center text-sm text-white/70">
              {mode === "login" ? t("login.new") : t("login.have")}{" "}
              <Link href={`/${other}${q}`} replace className="font-bold text-emerald-300 hover:text-emerald-200">
                {mode === "login" ? t("login.create") : t("login.btn")}
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-white/85">
        {label}
      </label>
      {children}
    </div>
  );
}
