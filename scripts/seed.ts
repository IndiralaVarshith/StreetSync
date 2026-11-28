/**
 * Loads the real, publicly listed Hyderabad civic contacts. No fake users, reports or photos:
 * everything else on StreetSync comes from real people using the app.
 *
 *   npm run db:seed            -> adds the departments if none exist yet
 *   npm run db:seed -- --reset -> wipes ALL data (users, reports, photos...) and re-adds them
 *
 * Every contact below was checked on the organisation's own website (see `source`).
 * Automatic alert emails stay OFF for these public helplines. An admin can switch them on.
 */
try {
  process.loadEnvFile();
} catch {
  /* no .env file: use defaults */
}

import { sql } from "drizzle-orm";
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
    console.log("Departments already exist. Nothing to do.");
    return;
  }
  await db.insert(schema.departments).values(
    HYDERABAD_DEPARTMENTS.map((d) => ({ ...d, id: crypto.randomUUID(), notify: false, createdAt: Date.now() })),
  );
  console.log(`Added ${HYDERABAD_DEPARTMENTS.length} official Hyderabad departments.`);
  console.log("Create your account at /signup, then make it an admin with:  npm run user -- admin you@example.com");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
