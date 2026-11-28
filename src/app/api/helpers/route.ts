import { z } from "zod";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { body, handle, HttpError, id, json, requireUser } from "@/lib/api";
import { HELPER_SKILLS } from "@/lib/categories";
import { normalizePhone, toPublicHelper } from "@/lib/helpers";

const SKILL_KEYS = HELPER_SKILLS.map((s) => s.key);

export const GET = handle(async (req: NextRequest) => {
  await requireUser(); // also enforced by the proxy; kept as defence in depth
  const p = req.nextUrl.searchParams;
  const user = await getUser();
  const skill = p.get("skill");
  const group = p.get("group");
  const availability = p.get("availability");
  const q = (p.get("q") ?? "").trim().toLowerCase();

  const rows = await db
    .select()
    .from(schema.helpers)
    .where(eq(schema.helpers.hidden, false))
    .orderBy(desc(schema.helpers.endorsements), desc(schema.helpers.updatedAt))
    .limit(500);

  const groupSkills = group ? HELPER_SKILLS.filter((s) => s.group === group).map((s) => s.key) : null;
  const helpers = rows
    .filter((h) => {
      const skills = h.skills.split(",");
      if (skill && !skills.includes(skill)) return false;
      if (groupSkills && !skills.some((s) => groupSkills.includes(s))) return false;
      if (availability && h.availability !== availability) return false;
      if (q && !`${h.name} ${h.area} ${h.languages} ${h.about}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .map((h) => toPublicHelper(h, !!user));

  return json({ helpers, signedIn: !!user });
});

const Input = z.object({
  name: z.string().trim().min(2, "Enter the helper's name").max(60),
  skills: z.array(z.string()).min(1, "Pick at least one skill").max(6),
  area: z.string().trim().min(2, "Enter the area they work in").max(80),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  phone: z.string().trim().min(8, "Enter a phone number"),
  whatsapp: z.boolean().default(true),
  languages: z.string().trim().max(80).default(""),
  experienceYears: z.number().int().min(0).max(60).default(0),
  about: z.string().trim().max(500).default(""),
  availability: z.enum(["available", "busy", "unavailable"]).default("available"),
  consent: z.literal(true, { error: "You must confirm the helper agreed to be listed" }),
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const input = await body(req, Input);
  if (!input.skills.every((s) => SKILL_KEYS.includes(s))) throw new HttpError(400, "Unknown skill");
  const phone = normalizePhone(input.phone);
  if (!phone) throw new HttpError(400, "Enter a valid phone number (10 digits, or with country code)");

  const dupe = await db.query.helpers.findFirst({ where: eq(schema.helpers.phone, phone) });
  if (dupe && !dupe.hidden) throw new HttpError(409, `This number is already listed as ${dupe.name}. Endorse them instead.`);

  const [{ n }] = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.helpers)
    .where(and(eq(schema.helpers.addedBy, user.id), gt(schema.helpers.createdAt, Date.now() - 86400_000)));
  if (n >= 10) throw new HttpError(429, "You've added a lot of helpers today. Try again tomorrow.");

  const now = Date.now();
  const helperId = id();
  await db.insert(schema.helpers).values({
    id: helperId,
    name: input.name,
    skills: input.skills.join(","),
    area: input.area,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    phone,
    whatsapp: input.whatsapp,
    languages: input.languages,
    experienceYears: input.experienceYears,
    about: input.about,
    availability: input.availability,
    addedBy: user.id,
    createdAt: now,
    updatedAt: now,
  });
  return json({ id: helperId }, 201);
});
