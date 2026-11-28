/**
 * Loads the real, publicly listed Hyderabad civic contacts. No fake users, reports or photos:
 * everything else on StreetSync comes from real people using the app.
 *
 *   npm run db:seed            -> adds the departments if none exist yet
 *   npm run db:seed -- --reset -> wipes ALL data (users, reports, photos...) and re-adds them
 *
 * Every contact below was checked on the organisation's own website (see `source`).
 * It also loads real problems reported in the news (scripts/data/official-reports.json).
 * Automatic alert emails stay OFF for these public helplines. An admin can switch them on.
 */
try {
  process.loadEnvFile();
} catch {
  /* no .env file: use defaults */
}

import { readFileSync } from "node:fs";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "../src/lib/db";

const reset = process.argv.includes("--reset");

type Dept = Omit<typeof schema.departments.$inferInsert, "id" | "createdAt">;

export const HYDERABAD_DEPARTMENTS: Dept[] = [
  {
    name: "GHMC – Greater Hyderabad Municipal Corporation",
    phone: "040-21111111",
    email: "",
    website: "https://igs.ghmc.gov.in/",
    source: "https://www.ghmc.gov.in/KeyContacts.aspx",
    categories: "garbage,streetlight,flood,animal",
  },
  {
    name: "HMWSSB – Hyderabad Water Supply & Sewerage Board",
    phone: "155313",
    email: "customer-support@hyderabadwater.gov.in",
    website: "https://www.hyderabadwater.gov.in/",
    source: "https://www.hyderabadwater.gov.in/en/index.php/contact-us",
    categories: "flood",
  },
  {
    name: "HYDRAA – Disaster Response & Asset Protection",
    phone: "1070",
    email: "",
    website: "https://hydraa.telangana.gov.in/",
    source: "https://hydraa.telangana.gov.in/",
    categories: "flood",
  },
  {
    name: "TGSPDCL – Southern Power Distribution Co. of Telangana",
    phone: "1912",
    email: "customerservice@tgsouthernpower.org",
    website: "https://tgsouthernpower.org/",
    source: "https://tgsouthernpower.org/",
    categories: "power",
  },
];

async function main() {
  if (reset) {
    for (const t of [
      schema.votes,
      schema.updates,
      schema.endorsements,
      schema.reports,
      schema.helpers,
      schema.photos,
      schema.notifications,
      schema.departments,
      schema.rateLimits,
      schema.users,
    ]) {
      await db.delete(t);
    }
    console.log("Wiped all data.");
  }
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.departments);
  if (n > 0) {
    console.log("Departments already exist.");
  } else {
    await db.insert(schema.departments).values(
      HYDERABAD_DEPARTMENTS.map((d) => ({ ...d, id: crypto.randomUUID(), notify: false, createdAt: Date.now() })),
    );
    console.log(`Added ${HYDERABAD_DEPARTMENTS.length} official Hyderabad departments.`);
  }
  await addPublicReports();
  console.log("Make your account an admin with:  npm run user -- admin you@example.com");
}

/**
 * Real problems reported publicly (news / official lists), from scripts/data/official-reports.json.
 * Added once each (matched by key), shown as "reported in <source>", never as a resident's report.
 */
async function addPublicReports() {
  type Item = { key: string; category: "flood" | "streetlight" | "power" | "garbage" | "animal"; subtype: string; severity: number; source: string; lat: number; lng: number; locality: string; address: string; title: string; description: string };
  const data = JSON.parse(readFileSync(join(__dirname, "data", "official-reports.json"), "utf8")) as {
    sources: Record<string, { name: string; url: string; date?: string }>;
    reports: Item[];
  };
  // A non-person account that "owns" these rows. Its password is random and never stored anywhere, so nobody can log in as it.
  const SYSTEM_ID = "public-source-reports";
  const sys = await db.query.users.findFirst({ where: eq(schema.users.id, SYSTEM_ID) });
  if (!sys) {
    await db.insert(schema.users).values({
      id: SYSTEM_ID,
      name: "Public news reports",
      email: "public-sources@streetsync.invalid",
      passwordHash: await bcrypt.hash(crypto.randomUUID() + crypto.randomUUID(), 12),
      createdAt: Date.now(),
    });
  }
  let added = 0;
  for (const r of data.reports) {
    const exists = await db.query.reports.findFirst({ where: eq(schema.reports.sourceKey, r.key) });
    if (exists) continue;
    const src = data.sources[r.source];
    // Dated to when the source reported it (falls back to now).
    const when = Date.parse(src.date ?? "") || Date.now();
    await db.insert(schema.reports).values({
      id: crypto.randomUUID(),
      category: r.category,
      subtype: r.subtype,
      title: r.title,
      description: r.description,
      lat: r.lat,
      lng: r.lng,
      address: r.address,
      locality: r.locality,
      severity: r.severity,
      userId: SYSTEM_ID,
      sourceKey: r.key,
      sourceName: src.name,
      sourceUrl: src.url,
      createdAt: when,
      lastActivityAt: when,
    });
    added++;
  }
  console.log(added ? `Added ${added} publicly reported problems.` : "Publicly reported problems already loaded.");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
