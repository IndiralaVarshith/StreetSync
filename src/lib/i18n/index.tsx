"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import en, { type DictKey } from "./en";
import hi from "./hi";
import te from "./te";
import ta from "./ta";
import kn from "./kn";

import { LANG_COOKIE, type Lang } from "./langs";
export { LANGS, LANG_COOKIE, isLang, type Lang } from "./langs";

const DICTS: Record<Lang, Partial<Record<DictKey, string>>> = { en, hi, te, ta, kn };

export type T = (key: DictKey, vars?: Record<string, string | number>) => string;

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: T;
  timeAgo: (ts: number, now?: number) => string;
  duration: (ms: number) => string;
};

const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
  }, []);

  const value = useMemo<Ctx>(() => {
    const dict = DICTS[lang];
    const t: T = (key, vars) => {
      let s = dict[key] ?? en[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    };
    const timeAgo = (ts: number, now = Date.now()) => {
      const m = Math.round(Math.max(0, now - ts) / 60000);
      if (m < 1) return t("time.now");
      if (m < 60) return t("time.min", { n: m });
      const h = Math.round(m / 60);
      if (h < 24) return t("time.hr", { n: h });
      return t("time.day", { n: Math.round(h / 24) });
    };
    const duration = (ms: number) => {
      const m = Math.max(0, Math.floor(ms / 60000));
      if (m < 60) return t("dur.min", { n: m });
      const h = Math.floor(m / 60);
      if (h < 48) return t("dur.hr", { n: h });
      return t("dur.day", { n: Math.round(h / 24) });
    };
    return { lang, setLang, t, timeAgo, duration };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}

/** Translated label helpers for categories, issue types, states and skills. */
export function labels(t: T) {
  return {
    cat: (c: string) => t(`cat.${c}` as DictKey),
    catShort: (c: string) => t(`cat.${c}.short` as DictKey),
    sub: (s: string) => t(`sub.${s}` as DictKey),
    state: (s: string) => t(`state.${s}` as DictKey),
    sev: (n: number) => t(`sev.${n}` as DictKey),
    skill: (s: string) => t(`skill.${s}` as DictKey),
  };
}
