"use server";

import { randomInt } from "node:crypto";
import { and, asc, desc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db/drizzle";
import {
  type PickedProject,
  picks,
  previouslySubmittedProjects,
  projects,
  reviewedProjects,
} from "@/db/schema";
import { getAdmin, isAdmin } from "@/lib/admin";
import { isMissingTable } from "@/server/pick-queries";

const PROJECTS_TAG = "projects";
const RULES_VERSION = "equal-v1";
const MAX_DRAWS = 3;
const PREVIEW_COUNT = 10;
const MAX_REASON_LENGTH = 200;
/** For a slow first request. Shorter than one pick takes on screen. */
const LOST_PICK_MARGIN_MS = 5000;

const uuid = z.uuid();
const voidAction = z.enum(["put_back", "discard"]);

export interface Pick {
  id: string;
  /** Projects in the pool when it was drawn, for "1 of 60". */
  poolSize: number;
  project: PickedProject;
}

interface Failure {
  message: string;
  status: "error" | "unauthorized";
}

/** The pick was undone, archived or never existed: take its card away. */
interface Gone {
  message: string;
  status: "gone";
}

export type MarkRevealedResult = { status: "saved" } | Gone | Failure;
export type VoidPickResult = { status: "voided" } | Gone | Failure;

export type StartPickResult =
  | {
      pick: Pick;
      /** Other names in the pool, for the picking animation. */
      previews: string[];
      /** True when an earlier pick was still open, so nothing new was drawn. */
      recovered: boolean;
      status: "picked";
    }
  | { status: "empty" }
  | Failure;

/** `nothing`: no pick was given to that request, so it is safe to draw. */
export type LostPickResult = StartPickResult | { status: "nothing" };

export type ArchiveResult =
  | { archived: number; episode: number | null; status: "archived" }
  | { queued: number; status: "no_picks" }
  | { status: "empty" }
  | { status: "open_pick" }
  | Failure;

const UNAUTHORIZED: Failure = {
  message: "You are signed out. Sign in again to continue.",
  status: "unauthorized",
};

function failure(error: unknown, message: string): Failure {
  console.error(message, error);
  return {
    message: isMissingTable(error)
      ? "The picks table does not exist yet. Nothing was changed."
      : message,
    status: "error",
  };
}

const isInPool = and(isNull(projects.deletedAt), isNull(projects.resetDate));
const isOpen = and(isNull(picks.revealedAt), isNull(picks.voidedAt));

/**
 * Everything that changes picks runs as one batch with this first. It has to be
 * a statement of its own: the next statement then sees what the previous holder
 * of the lock did. A check inside one big statement would see older data.
 */
const takeLock = () => db.execute(sql`SELECT pg_advisory_xact_lock(72001)`);

const closePick = (id: string) =>
  db
    .update(picks)
    .set({ revealedAt: sql`now()` })
    .where(and(eq(picks.id, id), isOpen));

/** Saves the drawn project as a pick, unless one is open or it is gone. */
function savePick(
  requestId: string,
  adminId: string,
  draw: { projectId: string; ticket: number; ticketsTotal: number } | null
) {
  return db.execute(sql`
    WITH winner AS (
      UPDATE ${projects} SET deleted_at = now()
      WHERE ${projects.id} = ${draw?.projectId ?? null}::uuid
        AND ${projects.deletedAt} IS NULL
        AND ${projects.resetDate} IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM ${picks}
          WHERE ${picks.requestId} = ${requestId}::uuid OR (${isOpen})
        )
      RETURNING id, name, description, github_repo_url, x_handle
    )
    INSERT INTO ${picks} (
      request_id, project_id, project, pool_size,
      ticket, tickets_total, rules_version, picked_by
    )
    SELECT
      ${requestId}::uuid,
      id,
      jsonb_build_object(
        'id', id,
        'name', name,
        'description', description,
        'githubRepoUrl', github_repo_url,
        'xHandle', x_handle
      ),
      ${draw?.ticketsTotal ?? 0}::int,
      ${draw?.ticket ?? 0}::int,
      ${draw?.ticketsTotal ?? 0}::int,
      ${RULES_VERSION},
      ${adminId}
    FROM winner
  `);
}

const readPick = (requestId: string) =>
  db
    .select()
    .from(picks)
    .where(or(eq(picks.requestId, requestId), isOpen))
    .orderBy(desc(eq(picks.requestId, requestId)))
    .limit(1);

/** Why a pick must not be shown as a new one, or null. */
function findEnd(pick: {
  archivedAt: Date | null;
  voidedAt: Date | null;
}): Failure | null {
  if (!(pick.archivedAt || pick.voidedAt)) {
    return null;
  }
  return {
    message: `That pick was ${pick.voidedAt ? "undone" : "already archived"}. Press again for a new one.`,
    status: "error",
  };
}

function somePreviews(names: string[]): string[] {
  const start = randomInt(names.length || 1);
  return [...names.slice(start), ...names.slice(0, start)].slice(
    0,
    PREVIEW_COUNT
  );
}

/**
 * Draws one project. The same requestId always returns the same pick, and an
 * open pick is returned instead of drawing a second one. `seenId` is the pick
 * the page has already shown: it is closed first, so it cannot come back.
 */
export async function startPick(
  requestId: string,
  seenId: string | null
): Promise<StartPickResult> {
  const admin = await getAdmin();
  if (!admin) {
    return UNAUTHORIZED;
  }

  try {
    const request = uuid.parse(requestId);
    const seen = uuid.nullable().parse(seenId);

    for (let attempt = 0; attempt < MAX_DRAWS; attempt += 1) {
      // Later attempts depend on what the earlier one found.
      // biome-ignore lint/performance/noAwaitInLoops: retries are sequential
      const pool = await db
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(isInPool)
        .orderBy(asc(projects.id));
      const ticket = pool.length > 0 ? randomInt(pool.length) : 0;
      const drawn = pool.at(ticket);

      const save = savePick(
        request,
        admin.id,
        drawn
          ? { projectId: drawn.id, ticket, ticketsTotal: pool.length }
          : null
      );
      const read = readPick(request);
      const [pick] = seen
        ? (await db.batch([takeLock(), closePick(seen), save, read]))[3]
        : (await db.batch([takeLock(), save, read]))[2];

      if (pick) {
        const end = findEnd(pick);
        if (end) {
          return end;
        }
        return {
          pick: { id: pick.id, poolSize: pick.poolSize, project: pick.project },
          previews: somePreviews(
            pool
              .filter((project) => project.id !== pick.projectId)
              .map((project) => project.name)
          ),
          recovered: pick.requestId !== request,
          status: "picked",
        };
      }
      if (!drawn) {
        return { status: "empty" };
      }
      // The drawn project left the pool in between: draw again.
    }
    return {
      message: "The queue changed while picking. Press again.",
      status: "error",
    };
  } catch (error) {
    return failure(error, "Picking failed. Press again.");
  }
}

/**
 * Ask this before `startPick` when the answer to a press got lost. That press
 * may have been given a pick from another tab, which can be closed by now. Then
 * `startPick` would not know about it and draw a second one.
 *
 * `waitedMs` is the time since the first press. Whatever was open since then is
 * what that press got, or would have got.
 */
export async function findLostPick(
  requestId: string,
  seenId: string | null,
  waitedMs: number
): Promise<LostPickResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }

  try {
    const request = uuid.parse(requestId);
    const seen = uuid.nullable().parse(seenId);
    const seconds =
      (z.number().min(0).parse(waitedMs) + LOST_PICK_MARGIN_MS) / 1000;

    // The lock lets a first request that is still running finish.
    const [, [own], [pick]] = await db.batch([
      takeLock(),
      db
        .select({ id: picks.id })
        .from(picks)
        .where(eq(picks.requestId, request)),
      db
        .select({
          archivedAt: picks.archivedAt,
          id: picks.id,
          poolSize: picks.poolSize,
          project: picks.project,
          revealedAt: picks.revealedAt,
          voidedAt: picks.voidedAt,
        })
        .from(picks)
        .where(
          and(
            ne(picks.requestId, request),
            sql`${picks.id} IS DISTINCT FROM ${seen}::uuid`,
            sql`coalesce(least(${picks.revealedAt}, ${picks.voidedAt}), 'infinity')
              >= now() - make_interval(secs => ${seconds}::float)`
          )
        )
        .orderBy(asc(picks.pickedAt))
        .limit(1),
    ]);
    // The press drew a pick of its own: `startPick` returns that one.
    if (own || !pick) {
      return { status: "nothing" };
    }
    return (
      findEnd(pick) ?? {
        pick: { id: pick.id, poolSize: pick.poolSize, project: pick.project },
        previews: [],
        recovered: pick.revealedAt === null,
        status: "picked",
      }
    );
  } catch (error) {
    return failure(error, "Picking failed. Press again.");
  }
}

/** What is in the box, for the claw. Without names: nobody sees those early. */
export async function getPool(): Promise<{ id: string }[]> {
  if (!(await isAdmin())) {
    return [];
  }
  return db.select({ id: projects.id }).from(projects).where(isInPool);
}

/** The pick that was drawn but not shown yet, for example after a reload. */
export async function getOpenPick(): Promise<Pick | null> {
  if (!(await isAdmin())) {
    return null;
  }

  try {
    const [pick] = await db
      .select({
        id: picks.id,
        poolSize: picks.poolSize,
        project: picks.project,
      })
      .from(picks)
      .where(isOpen)
      .limit(1);
    return pick ?? null;
  } catch (error) {
    if (isMissingTable(error)) {
      return null;
    }
    throw error;
  }
}

/** Closes a pick once its card is shown. Safe to repeat. */
export async function markRevealed(id: string): Promise<MarkRevealedResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }

  try {
    const pickId = uuid.parse(id);
    const [, , [pick]] = await db.batch([
      takeLock(),
      closePick(pickId),
      db
        .select({ voidedAt: picks.voidedAt })
        .from(picks)
        .where(eq(picks.id, pickId)),
    ]);
    if (!pick || pick.voidedAt) {
      return {
        message: pick
          ? "This pick was already undone."
          : "This pick does not exist.",
        status: "gone",
      };
    }
    // No cache refresh here: public pages show it after the delay by themselves.
    return { status: "saved" };
  } catch (error) {
    return failure(error, "The pick could not be saved.");
  }
}

/**
 * Undoes a pick. `put_back` returns the project to the pool, `discard` keeps it
 * out of the pool and out of the archive.
 */
export async function voidPick(
  id: string,
  action: "put_back" | "discard",
  reason?: string
): Promise<VoidPickResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }

  try {
    const pickId = uuid.parse(id);
    const chosen = voidAction.parse(action);
    const note = z.string().optional().parse(reason)?.trim();

    const [, , [pick]] = await db.batch([
      takeLock(),
      db.execute(sql`
        WITH voided AS (
          UPDATE ${picks} SET
            voided_at = now(),
            void_action = ${chosen},
            void_reason = ${note ? note.slice(0, MAX_REASON_LENGTH) : null}
          WHERE ${picks.id} = ${pickId}::uuid
            AND ${picks.voidedAt} IS NULL
            AND ${picks.archivedAt} IS NULL
          RETURNING project_id
        )
        UPDATE ${projects} SET deleted_at = NULL
        WHERE ${chosen} = 'put_back'
          AND ${projects.id} IN (SELECT project_id FROM voided)
      `),
      db
        .select({ voidAction: picks.voidAction })
        .from(picks)
        .where(eq(picks.id, pickId)),
    ]);

    if (pick?.voidAction !== chosen) {
      return {
        message: pick?.voidAction
          ? "This pick was already undone."
          : "This pick can no longer be undone.",
        status: "gone",
      };
    }
    updateTag(PROJECTS_TAG);
    return { status: "voided" };
  } catch (error) {
    return failure(error, "The pick could not be undone. Try again.");
  }
}

/**
 * Moves picked projects to the next episode and empties the queue. Refused while
 * a pick is open. With nothing picked it needs `allowNoPicks`, because it then
 * empties the queue without making an episode.
 */
export async function archiveStreamProjects(
  allowNoPicks = false
): Promise<ArchiveResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }

  try {
    const [, { rows }] = await db.batch([
      takeLock(),
      db.execute<{
        archived: number;
        episode: number | null;
        is_ready: boolean;
        open_picks: number;
        picked: number;
        queued: number;
      }>(sql`
        WITH picked AS (
          SELECT ${projects.id} AS id FROM ${projects}
          WHERE ${projects.deletedAt} IS NOT NULL
            AND NOT EXISTS (
              SELECT 1 FROM ${picks}
              WHERE ${picks.projectId} = ${projects.id}
                AND ${picks.voidAction} = 'discard'
            )
        ),
        state AS (
          SELECT
            (SELECT count(*)::int FROM ${picks} WHERE ${isOpen}) AS open_picks,
            (SELECT count(*)::int FROM picked) AS picked,
            (SELECT count(*)::int FROM ${projects}) AS queued,
            (SELECT coalesce(max(${reviewedProjects.batch}), 0) + 1 FROM ${reviewedProjects}) AS next_episode
        ),
        ready AS (
          SELECT next_episode FROM state
          WHERE open_picks = 0
            AND queued > 0
            AND (picked > 0 OR ${allowNoPicks === true}::boolean)
        ),
        reviewed_insert AS (
          INSERT INTO ${reviewedProjects} (
            name, github_repo_url, description, x_handle, batch
          )
          SELECT
            ${projects.name},
            ${projects.githubRepoUrl},
            ${projects.description},
            ${projects.xHandle},
            ready.next_episode
          FROM ${projects}
          CROSS JOIN ready
          WHERE ${projects.id} IN (SELECT id FROM picked)
          RETURNING batch
        ),
        previous_insert AS (
          INSERT INTO ${previouslySubmittedProjects} (
            name, github_repo_url, description, x_handle
          )
          SELECT
            ${projects.name},
            ${projects.githubRepoUrl},
            ${projects.description},
            ${projects.xHandle}
          FROM ${projects}
          CROSS JOIN ready
          ON CONFLICT (github_repo_url) DO NOTHING
        ),
        stamped AS (
          UPDATE ${picks} SET
            archived_at = now(),
            episode_number = CASE
              WHEN ${picks.voidedAt} IS NULL
              THEN (SELECT max(batch) FROM reviewed_insert)
            END
          WHERE ${picks.archivedAt} IS NULL AND EXISTS (SELECT 1 FROM ready)
        ),
        emptied AS (
          DELETE FROM ${projects} WHERE EXISTS (SELECT 1 FROM ready)
        )
        SELECT
          open_picks,
          picked,
          queued,
          EXISTS (SELECT 1 FROM ready) AS is_ready,
          (SELECT count(*)::int FROM reviewed_insert) AS archived,
          (SELECT max(batch) FROM reviewed_insert) AS episode
        FROM state
      `),
    ]);
    const [result] = rows;

    if (result.open_picks > 0) {
      return { status: "open_pick" };
    }
    if (result.queued === 0) {
      return { status: "empty" };
    }
    if (!result.is_ready) {
      return { queued: result.queued, status: "no_picks" };
    }

    updateTag(PROJECTS_TAG);
    revalidatePath("/", "layout");
    return {
      archived: result.archived,
      episode: result.episode,
      status: "archived",
    };
  } catch (error) {
    return failure(error, "Archiving failed. Nothing was changed.");
  }
}
