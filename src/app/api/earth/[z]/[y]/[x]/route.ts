/**
 * NASA Black Marble "Earth at night" city-lights tiles (public domain, NASA GIBS).
 * GIBS forbids browser caching and is slow (1-2 s per tile), so tiles are fetched once on the
 * server and then cached by browsers and the CDN. Only zoom 0-8 exists.
 */
const GIBS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8";

const memory = new Map<string, ArrayBuffer>();
const MEMORY_MAX_Z = 4; // zoom 0-4 is only 341 tiles: keep them in memory for instant replies

export async function GET(_req: Request, { params }: { params: Promise<{ z: string; y: string; x: string }> }) {
  const p = await params;
  const z = Number(p.z);
  const y = Number(p.y);
  const x = Number(p.x.replace(/\.png$/, ""));
  const n = 2 ** z;
  if (![z, y, x].every(Number.isInteger) || z < 0 || z > 8 || x < 0 || y < 0 || x >= n || y >= n) {
    return new Response("Not found", { status: 404 });
  }
  const key = `${z}/${y}/${x}`;
  let img = memory.get(key);
  if (!img) {
    const res = await fetch(`${GIBS}/${key}.png`, { cache: "force-cache", next: { revalidate: 60 * 60 * 24 * 30 } }).catch(() => null);
    if (!res?.ok || !res.headers.get("content-type")?.startsWith("image/")) return new Response("Unavailable", { status: 502 });
    img = await res.arrayBuffer();
    if (z <= MEMORY_MAX_Z) memory.set(key, img);
  }
  return new Response(img, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=2592000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
