import { z } from "zod";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { NextRequest } from "next/server";
import { body, handle, HttpError, id, json, requireUser } from "@/lib/api";
import { photoEntries } from "@/lib/photos";

/** Public gallery of recent report photos, with uploader names. */
export const GET = handle(async (req: NextRequest) => {
  await requireUser(); // also enforced by the proxy; kept as defence in depth
  const category = req.nextUrl.searchParams.get("category") || undefined;
  return json({ photos: await photoEntries({ category, limit: 120 }) });
});

const MAX_BYTES = 1_500_000;
const Input = z.object({
  dataUrl: z.string().regex(/^data:image\/(webp|jpeg|png);base64,/, "Photo must be a WebP, JPEG or PNG image"),
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const { dataUrl } = await body(req, Input, 2_200_000);

  const [{ n }] = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.photos)
    .where(and(eq(schema.photos.userId, user.id), gt(schema.photos.createdAt, Date.now() - 3600_000)));
  if (n >= 40) throw new HttpError(429, "Too many photo uploads. Try again in an hour.");

  const [meta, b64] = dataUrl.split(",", 2);
  const mime = meta.slice(5, meta.indexOf(";"));
  const data = Buffer.from(b64, "base64");
  if (data.length > MAX_BYTES) throw new HttpError(413, "Photo is too large");
  // Check the actual file contents, not just what the browser claims it is.
  if (sniff(data) !== mime) throw new HttpError(400, "That file isn't a real WebP, JPEG or PNG photo");

  const photoId = id();
  await db.insert(schema.photos).values({ id: photoId, mime, data, userId: user.id, createdAt: Date.now() });
  return json({ id: photoId });
});

/** Identifies an image by its magic bytes. Anything else (SVG, HTML, scripts) is rejected. */
function sniff(b: Buffer): string | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}
