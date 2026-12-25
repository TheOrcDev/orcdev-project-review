import "server-only";
import { gt, sql } from "drizzle-orm";
import { cacheLife } from "next/cache";
import { db } from "@/db/drizzle";
import { hordeWords } from "@/db/schema";
import { isMissingTable } from "@/server/pick-queries";

/**
 * For the signal that open pages ask. Read once every few seconds for
 * everybody. A failed read must fail here too: "not open" would be wrong.
 */
export async function isWordOpen(): Promise<boolean> {
  "use cache";
  // Next.js prepares the answer ahead and shares it only from 5 minutes
  // `expire` and 30 seconds `stale` on.
  cacheLife({ expire: 300, revalidate: 5, stale: 30 });

  try {
    const open = await db
      .select({ id: hordeWords.id })
      .from(hordeWords)
      .where(gt(hordeWords.closesAt, sql`now()`));
    return open.length > 0;
  } catch (error) {
    // Pages must keep working until the table is created.
    if (isMissingTable(error)) {
      return false;
    }
    throw error;
  }
}
