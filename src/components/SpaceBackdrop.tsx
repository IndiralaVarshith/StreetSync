"use client";

import { LiveEarth } from "@/components/map";
import { DEFAULT_CENTER } from "@/lib/client";
import { useTheme } from "@/lib/theme";

// Space behind the planet: deep blue while it's daytime where you are, black with stars at night.
export const DAY_SPACE = "radial-gradient(120% 90% at 50% 100%, #2f86d6 0%, #134a8e 30%, #082552 58%, #020c1f 100%)";
export const NIGHT_SPACE = "radial-gradient(120% 90% at 50% 100%, #0b1d3d 0%, #050d20 40%, #01040b 75%, #000 100%)";

/** Starfield made of tiny CSS gradients: costs nothing per frame. */
export function Stars({ show }: { show: boolean }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 ${show ? "opacity-100" : "opacity-0"}`}
      style={{
        backgroundImage: [
          "radial-gradient(1px 1px at 12% 18%, #fff 50%, transparent 51%)",
          "radial-gradient(1px 1px at 27% 7%, #fff 50%, transparent 51%)",
          "radial-gradient(1.5px 1.5px at 43% 22%, #fff 50%, transparent 51%)",
          "radial-gradient(1px 1px at 61% 11%, #dbeafe 50%, transparent 51%)",
          "radial-gradient(1px 1px at 78% 26%, #fff 50%, transparent 51%)",
          "radial-gradient(1.5px 1.5px at 88% 9%, #fff 50%, transparent 51%)",
          "radial-gradient(1px 1px at 6% 33%, #e0e7ff 50%, transparent 51%)",
          "radial-gradient(1px 1px at 35% 31%, #fff 50%, transparent 51%)",
          "radial-gradient(1px 1px at 70% 35%, #fff 50%, transparent 51%)",
          "radial-gradient(1px 1px at 95% 30%, #fff 50%, transparent 51%)",
        ].join(","),
        backgroundSize: "640px 420px",
      }}
    />
  );
}

/** The real, slowly turning Earth behind the login screen (same planet as the home page). */
export default function SpaceBackdrop({ className = "" }: { className?: string }) {
  const { phase } = useTheme();
  const night = phase === "night";
  return (
    <div className={`fixed inset-0 overflow-hidden ${className}`} aria-hidden>
      <div className="absolute inset-0 transition-[background] duration-1000" style={{ background: night ? NIGHT_SPACE : DAY_SPACE }} />
      <Stars show={night} />
      <div className="absolute inset-0">
        <LiveEarth className="h-full w-full" hero interactive={false} base="satellite" night={night} reports={[]} center={DEFAULT_CENTER} zoom={2} tilt={false} />
      </div>
    </div>
  );
}
