import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Plus_Jakarta_Sans, Noto_Sans_Devanagari, Noto_Sans_Telugu, Noto_Sans_Tamil, Noto_Sans_Kannada } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import Nav from "@/components/Nav";
import { I18nProvider } from "@/lib/i18n";
import { isLang, LANG_COOKIE } from "@/lib/i18n/langs";
import { ThemeProvider, type ThemeMode } from "@/lib/theme";
import { phaseAt } from "@/lib/sun";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const dev = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-noto-dev", display: "swap", preload: false });
const tel = Noto_Sans_Telugu({ subsets: ["telugu"], variable: "--font-noto-te", display: "swap", preload: false });
const tam = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-noto-ta", display: "swap", preload: false });
const kan = Noto_Sans_Kannada({ subsets: ["kannada"], variable: "--font-noto-kn", display: "swap", preload: false });

export const metadata: Metadata = {
  title: { default: "StreetSync: greener, safer streets", template: "%s · StreetSync" },
  description:
    "Report flooded roads, dark streets, power cuts, garbage and animals in trouble. Neighbours confirm, officials get alerted, fixes are proven with photos.",
  applicationName: "StreetSync",
};

export const viewport: Viewport = {
  themeColor: "#0e8a4e",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const c = jar.get(LANG_COOKIE)?.value;
  const lang = isLang(c) ? c : "en";
  // Pick the theme on the server so the page never flashes the wrong one.
  const m = jar.get("ss_theme")?.value;
  const mode: ThemeMode = m === "day" || m === "night" ? m : "auto";
  const lat = Number(process.env.NEXT_PUBLIC_DEFAULT_LAT ?? 17.385);
  const lng = Number(process.env.NEXT_PUBLIC_DEFAULT_LNG ?? 78.4867);
  const phase = mode === "auto" ? phaseAt(lat, lng) : mode;
  return (
    <html lang={lang} data-theme={phase} suppressHydrationWarning className={`${jakarta.variable} ${dev.variable} ${tel.variable} ${tam.variable} ${kan.variable}`}>
      <body className="min-h-dvh antialiased">
        <ThemeProvider initialMode={mode} initialPhase={phase}>
          <I18nProvider initial={lang}>
            <Nav />
            <main className="pb-24 md:pb-0">{children}</main>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
