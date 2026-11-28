"use client";

import dynamic from "next/dynamic";

const Loading = () => (
  <div className="grid h-full w-full animate-pulse place-items-center bg-gradient-to-br from-brand-50 to-sky-50 text-sm font-medium text-brand-700">
    🌍
  </div>
);

// MapLibre needs the browser (WebGL), so maps render client-side only.
export const ReportsMap = dynamic(() => import("./Map3D").then((m) => m.ReportsMap), { ssr: false, loading: Loading });
export const LocationPicker = dynamic(() => import("./Map3D").then((m) => m.LocationPicker), { ssr: false, loading: Loading });
export const MiniMap = dynamic(() => import("./Map3D").then((m) => m.MiniMap), { ssr: false, loading: Loading });

/** The live planet used as a full-screen background (no light loading placeholder). */
export const LiveEarth = dynamic(() => import("./Map3D").then((m) => m.ReportsMap), { ssr: false, loading: () => <div className="h-full w-full" /> });
