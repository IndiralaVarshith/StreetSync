import { sqliteTable, text, integer, real, blob, primaryKey, index } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  area: text("area"),
  role: text("role", { enum: ["user", "admin", "authority"] }).notNull().default("user"),
  /** Official/admin powers are only granted once the person proves they own the email. */
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

export const photos = sqliteTable("photos", {
  id: text("id").primaryKey(),
  mime: text("mime").notNull(),
  data: blob("data", { mode: "buffer" }).notNull(),
  userId: text("user_id").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const reports = sqliteTable(
  "reports",
  {
    id: text("id").primaryKey(),
    category: text("category", { enum: ["flood", "streetlight", "power", "garbage", "animal"] }).notNull(),
    subtype: text("subtype").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    address: text("address").notNull().default(""),
    locality: text("locality").notNull().default(""),
    severity: integer("severity").notNull().default(2),
    status: text("status", { enum: ["open", "in_progress", "resolved"] }).notNull().default("open"),
    hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
    photoId: text("photo_id"),
    afterPhotoId: text("after_photo_id"),
    /** Problems taken from a public source (news / official list) rather than a resident. */
    sourceKey: text("source_key"),
    sourceName: text("source_name").notNull().default(""),
    sourceUrl: text("source_url").notNull().default(""),
    feeder: text("feeder"),
    userId: text("user_id").notNull(),
    upvotes: integer("upvotes").notNull().default(0),
    confirms: integer("confirms").notNull().default(0),
    denies: integer("denies").notNull().default(0),
    flags: integer("flags").notNull().default(0),
    restoredVotes: integer("restored_votes").notNull().default(0),
    createdAt: integer("created_at").notNull(),
    lastActivityAt: integer("last_activity_at").notNull(),
    resolvedAt: integer("resolved_at"),
  },
  (t) => [index("reports_cat_status").on(t.category, t.status), index("reports_latlng").on(t.lat, t.lng)],
);

export const votes = sqliteTable(
  "votes",
  {
    reportId: text("report_id").notNull(),
    userId: text("user_id").notNull(),
    kind: text("kind", { enum: ["upvote", "confirm", "deny", "flag", "restored"] }).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.reportId, t.userId, t.kind] })],
);

export const updates = sqliteTable(
  "updates",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id").notNull(),
    userId: text("user_id").notNull(),
    kind: text("kind", { enum: ["comment", "status", "resolved", "restored", "reopened"] }).notNull(),
    message: text("message").notNull().default(""),
    photoId: text("photo_id"),
    official: integer("official", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("updates_report").on(t.reportId)],
);

export const helpers = sqliteTable("helpers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  skills: text("skills").notNull(), // comma-separated skill keys
  area: text("area").notNull(),
  lat: real("lat"),
  lng: real("lng"),
  phone: text("phone").notNull(),
  whatsapp: integer("whatsapp", { mode: "boolean" }).notNull().default(true),
  languages: text("languages").notNull().default(""),
  experienceYears: integer("experience_years").notNull().default(0),
  about: text("about").notNull().default(""),
  availability: text("availability", { enum: ["available", "busy", "unavailable"] }).notNull().default("available"),
  endorsements: integer("endorsements").notNull().default(0),
  addedBy: text("added_by").notNull(),
  hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const endorsements = sqliteTable(
  "endorsements",
  {
    helperId: text("helper_id").notNull(),
    userId: text("user_id").notNull(),
    note: text("note").notNull().default(""),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.helperId, t.userId] })],
);

/** A government department / office that is responsible for some issue types. */
export const departments = sqliteTable("departments", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Official email ("" if the department publishes none). */
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  website: text("website").notNull().default(""),
  /** Where the contact details were verified (official page URL). */
  source: text("source").notNull().default(""),
  /** Send automatic alert emails. Off for public helplines until an admin turns it on. */
  notify: integer("notify", { mode: "boolean" }).notNull().default(false),
  categories: text("categories").notNull(), // comma-separated category keys
  createdAt: integer("created_at").notNull(),
});

/** Fixed-window counters for login / signup / upload rate limits. */
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: integer("reset_at").notNull(),
});

/** Log of alert emails sent to departments. */
export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id").notNull(),
    departmentId: text("department_id").notNull(),
    email: text("email").notNull(),
    status: text("status", { enum: ["sent", "failed", "skipped"] }).notNull(),
    error: text("error"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("notifications_report").on(t.reportId)],
);
