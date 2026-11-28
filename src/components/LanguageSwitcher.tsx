"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Languages } from "lucide-react";
import { LANGS, useI18n } from "@/lib/i18n";

export default function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGS.find((l) => l.code === lang)!;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="btn-outline px-3"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t("nav.language")}: ${current.english}`}
        title={t("nav.language")}
      >
        <Languages size={17} className="text-brand-600" />
        <span className="hidden sm:inline">{current.native}</span>
      </button>
      {open && (
        <ul role="listbox" className="absolute right-0 top-12 z-[2000] w-52 animate-rise overflow-hidden rounded-3xl border border-brand-900/10 bg-surface p-1.5 shadow-lift">
          {LANGS.map((l) => (
            <li key={l.code}>
              <button
                role="option"
                aria-selected={l.code === lang}
                onClick={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left text-sm transition ${
                  l.code === lang ? "bg-brand-50 font-semibold text-brand-800" : "hover:bg-brand-50/60"
                }`}
              >
                <span>
                  <span className="block text-base">{l.native}</span>
                  <span className="text-xs text-forest/50">{l.english}</span>
                </span>
                {l.code === lang && <Check size={16} className="text-brand-600" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
