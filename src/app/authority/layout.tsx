import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";

/** Server-side gate: only verified officials and admins can even load this page. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await getUser();
  if (!u || (u.role !== "admin" && u.role !== "authority")) notFound();
  return children;
}
