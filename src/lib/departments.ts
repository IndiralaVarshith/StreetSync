import type { schema } from "./db";

export type PublicDept = { id: string; name: string; email: string; phone: string; website: string; source: string; notify: boolean; categories: string[] };

export const toDept = (d: typeof schema.departments.$inferSelect): PublicDept => ({
  id: d.id,
  name: d.name,
  email: d.email,
  phone: d.phone,
  website: d.website,
  source: d.source,
  notify: d.notify,
  categories: d.categories.split(","),
});

