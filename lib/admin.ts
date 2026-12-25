import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import { accounts } from "@/db/schema";
import { auth } from "@/lib/auth";

/*
 * Both admin rules of the site live here, and nowhere else. They are different
 * on purpose: the email opens the admin pages and picking, the GitHub account
 * announces a winner. Making them one rule changes who can do what, so that is
 * OrcDev's decision.
 */

const ADMIN_GITHUB_ID = "7549148"; // TheOrcDev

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

/** Whether this signed-in person may announce the winner of a voting round. */
export async function canAnnounceWinner(userId: string): Promise<boolean> {
  const [account] = await db
    .select({ accountId: accounts.accountId })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "github")))
    .limit(1);

  return account?.accountId === ADMIN_GITHUB_ID;
}
