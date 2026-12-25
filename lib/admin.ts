import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import { accounts } from "@/db/schema";
import { auth } from "@/lib/auth";

const ADMIN_GITHUB_ID = "7549148"; // TheOrcDev

/**
 * The one admin check, for every page and action. The email and the GitHub
 * account must both match. Fails closed: nobody is admin when signed out or
 * when ADMIN_EMAIL is unset.
 */
export async function getAdmin() {
  // Read the session first so this never resolves while prerendering.
  const session = await auth.api.getSession({ headers: await headers() });
  const adminEmail = process.env.ADMIN_EMAIL;

  if (!(adminEmail && session?.user?.email === adminEmail)) {
    return null;
  }

  const [account] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      and(
        eq(accounts.userId, session.user.id),
        eq(accounts.providerId, "github"),
        eq(accounts.accountId, ADMIN_GITHUB_ID)
      )
    )
    .limit(1);

  return account ? session.user : null;
}

export async function isAdmin(): Promise<boolean> {
  return (await getAdmin()) !== null;
}
