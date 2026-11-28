import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";

/** Server-side gate: admins only. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await getUser();
  if (!u || u.role !== "admin") notFound();
  return children;
}
