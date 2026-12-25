import "server-only";
import { and, count, desc, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { picks, projects } from "@/db/schema";
import { hasErrorCode } from "@/lib/db-errors";

/** What shows the number of waiting projects. A submission updates only this. */
export const QUEUE_TAG = "queue";

/** Stream viewers are several seconds behind, so public pages wait this long. */
export const PUBLIC_DELAY = sql`interval '30 seconds'`;

/** A table or a column does not exist yet. */
const MISSING = ["42P01", "42703"];

export function isMissingTable(error: unknown): boolean {
  return MISSING.some((code) => hasErrorCode(error, code));
}

/** This stream has a Horde pick that was not undone. */
export const isHordeDone = sql`EXISTS (
  SELECT 1 FROM ${picks}
  WHERE ${picks.kind} = 'horde'
    AND ${picks.voidedAt} IS NULL
    AND ${picks.archivedAt} IS NULL
)`;

/** Projects in the pool, plus any pick the public must not notice yet. */
export async function countPublicPool(): Promise<number> {
  const inPool = sql`${projects.deletedAt} IS NULL`;
  const notPublicYet = sql`EXISTS (
    SELECT 1 FROM ${picks}
    WHERE ${picks.projectId} = ${projects.id}
      AND ${picks.voidedAt} IS NULL
      AND (${picks.revealedAt} IS NULL OR ${picks.revealedAt} > now() - ${PUBLIC_DELAY})
  )`;
  const countWhere = async (condition: typeof inPool) => {
    const [row] = await db
      .select({ count: count() })
      .from(projects)
      .where(and(isNull(projects.resetDate), condition));
    return row?.count ?? 0;
  };

  try {
    return await countWhere(sql`(${inPool} OR ${notPublicYet})`);
  } catch (error) {
    // Public pages must keep working until the picks table is created.
    if (isMissingTable(error)) {
      return countWhere(inPool);
    }
    throw error;
  }
}

/** This stream's picks for public pages, newest first. */
export async function getLatestPicks(limit = 3) {
  try {
    return await db
      .select({
        id: picks.id,
        kind: picks.kind,
        poolSize: picks.poolSize,
        project: picks.project,
        revealedAt: picks.revealedAt,
      })
      .from(picks)
      .where(
        and(
          isNotNull(picks.revealedAt),
          sql`${picks.revealedAt} <= now() - ${PUBLIC_DELAY}`,
          isNull(picks.voidedAt),
          isNull(picks.archivedAt)
        )
      )
      .orderBy(desc(picks.revealedAt))
      .limit(limit);
  } catch (error) {
    if (isMissingTable(error)) {
      return [];
    }
    throw error;
  }
}
