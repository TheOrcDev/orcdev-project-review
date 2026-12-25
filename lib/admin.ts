import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import { accounts } from "@/db/schema";
import { auth } from "@/lib/auth";

/**
 * The number of github.com/TheOrcDev. GitHub never changes it or gives it to
 * another account, unlike a user name or an email address. It is public.
 */
const ADMIN_GITHUB_ID = "7549148";

/**
 * The one place that decides who is admin. Every admin page, server action and
 * route asks here, on the server. Everyone is refused unless the signed-in
 * person has OrcDev's GitHub account. If that cannot be read, this throws, so
 * nobody gets in then either.
 */
export async function getAdmin() {
  // Read the session first so this never resolves while prerendering.
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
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
