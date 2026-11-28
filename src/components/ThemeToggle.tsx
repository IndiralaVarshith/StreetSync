"use client";

import { Moon, Sun, SunMoon } from "lucide-react";
import { useTheme, type ThemeMode } from "@/lib/theme";

const NEXT: Record<ThemeMode, ThemeMode> = { auto: "day", day: "night", night: "auto" };
const LABEL: Record<ThemeMode, string> = {
  auto: "Auto: follows sunrise and sunset where you are",
  day: "Day theme",
  night: "Night theme",
};

export default function ThemeToggle() {
  const { mode, phase, setMode } = useTheme();
  const Icon = mode === "auto" ? SunMoon : mode === "day" ? Sun : Moon;
  return (
    <button onClick={() => setMode(NEXT[mode])} className="btn-outline relative px-3" title={LABEL[mode]} aria-label={LABEL[mode]}>
      <Icon size={17} className={phase === "night" ? "text-amber-300" : "text-amber-500"} />
      {mode === "auto" && (
        <span className="absolute -bottom-1 -right-1 rounded-full bg-brand-600 px-1 text-[9px] font-extrabold uppercase leading-4 text-white">A</span>
      )}
    </button>
  );
}
