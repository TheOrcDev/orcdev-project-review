import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { accounts } from "@/db/schema";

const MIN_ACCOUNT_AGE_DAYS = 90;
const MIN_PUBLIC_REPOS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export type GitHubAccountResult =
  | { ageDays: number; ok: true; publicRepos: number; username: string }
  | {
      /** The account breaks the rule. False: it could not be checked. */
      isRefused: boolean;
      message: string;
      ok: false;
      status: number;
    };

/** The same rule for voting and joining in: keeps throwaway accounts out. */
export async function checkGitHubAccount(
  userId: string,
  purpose: string
): Promise<GitHubAccountResult> {
  const [account] = await db
    .select({ accessToken: accounts.accessToken })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "github")))
    .limit(1);
  if (!account?.accessToken) {
    return {
      isRefused: false,
      message: "GitHub account not linked",
      ok: false,
      status: 400,
    };
  }

  const response = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${account.accessToken}`,
    },
  });
  if (!response.ok) {
    return {
      isRefused: false,
      message: "Failed to verify GitHub account",
      ok: false,
      status: 500,
    };
  }

  const user: { created_at: string; login: string; public_repos: number } =
    await response.json();
  const ageDays = Math.floor(
    (Date.now() - Date.parse(user.created_at)) / DAY_MS
  );
  if (ageDays < MIN_ACCOUNT_AGE_DAYS) {
    return {
      isRefused: true,
      message: `GitHub account must be at least ${MIN_ACCOUNT_AGE_DAYS} days old (yours: ${ageDays} days)`,
      ok: false,
      status: 403,
    };
  }
  if (user.public_repos < MIN_PUBLIC_REPOS) {
    return {
      isRefused: true,
      message: `You need at least ${MIN_PUBLIC_REPOS} public repos to ${purpose} (you have ${user.public_repos})`,
      ok: false,
      status: 403,
    };
  }
  return {
    ageDays,
    ok: true,
    publicRepos: user.public_repos,
    username: user.login,
  };
}
