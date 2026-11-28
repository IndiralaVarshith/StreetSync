"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { phaseAt } from "./sun";
import { DEFAULT_CENTER } from "./client";

export type ThemeMode = "auto" | "day" | "night";
export type Phase = "day" | "night";
export const THEME_COOKIE = "ss_theme";

type Ctx = { mode: ThemeMode; phase: Phase; setMode: (m: ThemeMode) => void };
const ThemeContext = createContext<Ctx | null>(null);

/** Where to measure sunrise/sunset: the user's last known location, else the city centre. */
function here(): [number, number] {
  try {
    const v = JSON.parse(localStorage.getItem("ss_loc") ?? "null");
    if (Array.isArray(v) && v.length === 2) return v as [number, number];
  } catch {
    /* ignore */
  }
  return DEFAULT_CENTER;
}

export function ThemeProvider({ initialMode, initialPhase, children }: { initialMode: ThemeMode; initialPhase: Phase; children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const [phase, setPhase] = useState<Phase>(initialPhase);

  useEffect(() => {
    const update = () => {
      const p: Phase = mode === "auto" ? phaseAt(...here()) : mode;
      setPhase(p);
      document.documentElement.dataset.theme = p;
    };
    update();
    const timer = setInterval(update, 60_000); // re-check every minute: flips at sunset/sunrise
    return () => clearInterval(timer);
  }, [mode]);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    document.cookie = `${THEME_COOKIE}=${m}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  return <ThemeContext.Provider value={{ mode, phase, setMode }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}

/** Remember the user's position so the day/night switch follows their own sunset. */
export function rememberLocation(p: [number, number]) {
  try {
    localStorage.setItem("ss_loc", JSON.stringify([Number(p[0].toFixed(2)), Number(p[1].toFixed(2))]));
  } catch {
    /* ignore */
  }
}
