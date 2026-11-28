import "server-only";
import { schema } from "./db";

export type HelperRow = typeof schema.helpers.$inferSelect;

/** Phone numbers are only shown to signed-in neighbours, to limit scraping. */
export function toPublicHelper(h: HelperRow, viewerSignedIn: boolean) {
  return {
    id: h.id,
    name: h.name,
    skills: h.skills.split(",").filter(Boolean),
    area: h.area,
    lat: h.lat,
    lng: h.lng,
    phone: viewerSignedIn ? h.phone : null,
    whatsapp: h.whatsapp,
    languages: h.languages,
    experienceYears: h.experienceYears,
    about: h.about,
    availability: h.availability,
    endorsements: h.endorsements,
    addedBy: h.addedBy,
    hidden: h.hidden,
    createdAt: h.createdAt,
    updatedAt: h.updatedAt,
  };
}
export type PublicHelper = ReturnType<typeof toPublicHelper>;

export function normalizePhone(raw: string) {
  const digits = raw.replace(/[^\d+]/g, "");
  if (/^\d{10}$/.test(digits)) return `+91${digits}`;
  if (/^0\d{10}$/.test(digits)) return `+91${digits.slice(1)}`;
  if (/^91\d{10}$/.test(digits)) return `+${digits}`;
  if (/^\+\d{8,15}$/.test(digits)) return digits;
  return null;
}
