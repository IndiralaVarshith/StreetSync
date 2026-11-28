import { z } from "zod";
import { db, schema } from "@/lib/db";
import { body, handle, HttpError, id, json, requireUser } from "@/lib/api";
import { toDept } from "@/lib/departments";

const CATS = ["flood", "streetlight", "power", "garbage", "animal"] as const;

/** Which department handles which issue type (official public contacts). */
export const GET = handle(async () => {
  await requireUser();
  const rows = await db.select().from(schema.departments);
  return json({ departments: rows.map(toDept) });
});

const httpsUrl = z
  .string()
  .trim()
  .max(300)
  .refine((u) => u === "" || /^https:\/\/[^\s<>"]+$/.test(u), "Website must start with https://");

const Input = z.object({
  name: z.string().trim().min(3, "Enter the department name").max(100).refine((s) => !/[<>]/.test(s), "No < or > please"),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().max(254).email("Enter a valid official email")]).default(""),
  phone: z.string().trim().max(30).regex(/^[0-9+\-() ]*$/, "Phone can contain digits, spaces, + - ( ) only").default(""),
  website: httpsUrl.default(""),
  notify: z.boolean().default(true),
  categories: z.array(z.enum(CATS)).min(1, "Pick at least one issue type"),
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  if (user.role !== "admin") throw new HttpError(403, "Only admins can add departments");
  const input = await body(req, Input);
  if (!input.email && !input.phone) throw new HttpError(400, "Add an email or a phone number");
  const deptId = id();
  await db.insert(schema.departments).values({
    id: deptId,
    name: input.name,
    email: input.email,
    phone: input.phone,
    website: input.website,
    source: "Added by admin",
    notify: input.notify && !!input.email,
    categories: input.categories.join(","),
    createdAt: Date.now(),
  });
  return json({ id: deptId }, 201);
});
