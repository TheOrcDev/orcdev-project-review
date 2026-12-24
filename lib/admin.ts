import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/** Fails closed: nobody is admin when signed out or when ADMIN_EMAIL is unset. */
export async function getAdmin() {
  // Read the session first so this never resolves while prerendering.
  const session = await auth.api.getSession({ headers: await headers() });
  const adminEmail = process.env.ADMIN_EMAIL;

  return adminEmail && session?.user?.email === adminEmail
    ? session.user
    : null;
}

export async function isAdmin(): Promise<boolean> {
  return (await getAdmin()) !== null;
}
