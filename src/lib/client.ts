"use client";

import useSWR from "swr";

/** Session expired or logged out in another tab: go back to the login screen. */
function onUnauthorized(url: string) {
  if (typeof window === "undefined" || url.startsWith("/api/auth/")) return;
  const p = window.location.pathname;
  if (p !== "/login" && p !== "/signup") window.location.assign(`/login?next=${encodeURIComponent(p + window.location.search)}`);
}

export const fetcher = async (url: string) => {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) onUnauthorized(url);
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
};

export async function api<T = any>(url: string, method: string, payload?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: payload ? { "Content-Type": "application/json" } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) onUnauthorized(url);
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export type Me = {
  id: string;
  name: string;
  email: string;
  area: string | null;
  emailVerified: boolean;
  role: "user" | "admin" | "authority";
  departments: { id: string; name: string; categories: string[] }[];
} | null;

export function useMe() {
  const { data, isLoading, mutate } = useSWR<{ user: Me }>("/api/auth/me", fetcher);
  return { me: data?.user ?? null, loading: isLoading, mutate };
}

/** Shrinks a photo in the browser so uploads stay small (free-tier friendly). */
export async function compressImage(file: File, maxSide = 1280, quality = 0.72): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  let img: CanvasImageSource;
  let w: number;
  let h: number;
  if (bitmap) {
    img = bitmap;
    w = bitmap.width;
    h = bitmap.height;
  } else {
    const el = new Image();
    el.src = URL.createObjectURL(file);
    await el.decode();
    img = el;
    w = el.naturalWidth;
    h = el.naturalHeight;
  }
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  let url = canvas.toDataURL("image/webp", quality);
  if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", quality);
  return url;
}

export async function uploadPhoto(file: File): Promise<string> {
  const dataUrl = await compressImage(file);
  const { id } = await api<{ id: string }>("/api/photos", "POST", { dataUrl });
  return id;
}

export const photoUrl = (id: string) => `/api/photos/${id}`;

export function timeAgo(ts: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} day${d > 1 ? "s" : ""} ago`;
  return new Date(ts).toLocaleDateString();
}

export function duration(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export const DEFAULT_CENTER: [number, number] = [
  Number(process.env.NEXT_PUBLIC_DEFAULT_LAT ?? 17.385),
  Number(process.env.NEXT_PUBLIC_DEFAULT_LNG ?? 78.4867),
];
export const DEFAULT_ZOOM = Number(process.env.NEXT_PUBLIC_DEFAULT_ZOOM ?? 15);

/** Free reverse geocoding via OpenStreetMap Nominatim (1 request/second policy, so callers debounce). */
export async function reverseGeocode(lat: number, lng: number): Promise<{ address: string; locality: string } | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      { headers: { "Accept-Language": "en" } },
    );
    if (!res.ok) return null;
    const d = await res.json();
    const a = d.address ?? {};
    const locality = a.suburb || a.neighbourhood || a.city_district || a.quarter || a.village || a.town || a.city || "";
    const parts = [a.road, a.neighbourhood, a.suburb, a.city || a.town].filter(Boolean);
    return { address: [...new Set(parts)].join(", ") || d.display_name || "", locality };
  } catch {
    return null;
  }
}

export function getPosition(): Promise<[number, number]> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Location is not available on this device"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([p.coords.latitude, p.coords.longitude]),
      (e) => reject(new Error(e.code === 1 ? "Location permission denied" : "Couldn't get your location")),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  });
}

export function waLink(phone: string, text?: string) {
  return `https://wa.me/${phone.replace(/[^\d]/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
