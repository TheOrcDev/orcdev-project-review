"use server";

import { randomInt } from "node:crypto";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db/drizzle";
import {
  episodes,
  hordeEntries,
  hordeWords,
  type PickedProject,
  picks,
  previouslySubmittedProjects,
  projects,
  reviewedProjects,
  verifications,
} from "@/db/schema";
import { getAdmin, isAdmin } from "@/lib/admin";
import { getStreamState } from "@/server/episode-queries";
import {
  isHordeDone,
  isMissingTable,
  PUBLIC_DELAY,
} from "@/server/pick-queries";

const PROJECTS_TAG = "projects";
const RULES_VERSION = { horde: "horde-v1", main: "equal-v1" };
const MAX_DRAWS = 3;
const PREVIEW_COUNT = 10;
const MAX_REASON_LENGTH = 200;

const uuid = z.uuid();
const voidAction = z.enum(["put_back", "discard"]);
const pickKind = z.enum(["main", "horde"]);

export type PickKind = z.infer<typeof pickKind>;

export interface Pick {
  id: string;
  /** `horde`: drawn only from projects of people who joined in. */
  kind: PickKind;
  /** Projects in this draw, for "1 of 60". */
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
  /** This stream already has its Horde pick. */
  | { message: string; status: "horde_done" }
  | Gone
  /** `error` can pass: keep the request id and ask again with it. */
  | Failure;

export type ArchiveResult =
  | { archived: number; episode: number | null; status: "archived" }
  | { queued: number; status: "no_picks" }
  | { status: "empty" }
  /** This episode is live, and archiving during it was not chosen. */
  | { episode: number; status: "live" }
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
      ? "A database table does not exist yet. Nothing was changed."
      : message,
    status: "error",
  };
}

const hasJoined = sql`EXISTS (
  SELECT 1 FROM ${hordeEntries}
  WHERE ${hordeEntries.projectId} = ${projects.id}
    AND ${hordeEntries.archivedAt} IS NULL
)`;
const isInPool = and(isNull(projects.deletedAt), isNull(projects.resetDate));
const isOpen = and(isNull(picks.revealedAt), isNull(picks.voidedAt));

/**
 * Everything that changes picks runs as one batch with this first. It has to be
 * a statement of its own: the next statement then sees what the previous holder
 * of the lock did. A check inside one big statement would see older data.
 */
const takeLock = () => db.execute(sql`SELECT pg_advisory_xact_lock(72001)`);

const closePick = (id: string | null) =>
  db
    .update(picks)
    .set({ revealedAt: sql`now()` })
    .where(and(sql`${picks.id} = ${id}::uuid`, isOpen));

/**
 * Closes the secret word before a Horde draw, so everybody who was told that
 * they are in is really in. Not when nothing can be drawn anyway.
 */
const closeWordForDraw = (requestId: string, seenId: string | null) =>
  db.execute(sql`
    UPDATE ${hordeWords} SET closes_at = clock_timestamp()
    WHERE ${hordeWords.closesAt} > clock_timestamp()
      AND NOT ${isHordeDone}
      AND ${notedPick(requestId)} IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM ${picks}
        WHERE ${picks.requestId} = ${requestId}::uuid
          OR (${isOpen} AND ${picks.id} IS DISTINCT FROM ${seenId}::uuid)
      )
      AND EXISTS (SELECT 1 FROM ${projects} WHERE ${isInPool} AND ${hasJoined})
  `);

/**
 * A request that got another tab's open pick has no pick of its own. That is
 * noted here, or a retry after a lost answer would draw a second pick once the
 * first one is closed. The table is the sign-in library's, made for values that
 * expire: it reads them by their exact name and deletes them when they do.
 */
const noteName = (requestId: string) => `pick-request:${requestId}`;
const notedPick = (requestId: string) => sql`(
  SELECT ${verifications.value} FROM ${verifications}
  WHERE ${verifications.identifier} = ${noteName(requestId)}
  LIMIT 1
)`;

const noteOpenPick = (requestId: string) =>
  db.execute(sql`
    INSERT INTO ${verifications} (id, identifier, value, expires_at)
    SELECT
      gen_random_uuid()::text,
      ${noteName(requestId)},
      ${picks.id}::text,
      now() + interval '1 day'
    FROM ${picks}
    WHERE ${isOpen}
      AND ${notedPick(requestId)} IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM ${picks} WHERE ${picks.requestId} = ${requestId}::uuid
      )
  `);

/** Saves the drawn project as a pick, unless one is open or it is gone. */
function savePick(
  kind: PickKind,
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
        AND ${notedPick(requestId)} IS NULL
        AND NOT (${kind} = 'horde' AND ${isHordeDone})
      RETURNING id, name, description, github_repo_url, x_handle
    )
    INSERT INTO ${picks} (
      request_id, kind, project_id, project, pool_size,
      ticket, tickets_total, rules_version, picked_by
    )
    SELECT
      ${requestId}::uuid,
      ${kind},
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
      ${RULES_VERSION[kind]},
      ${adminId}
    FROM winner
  `);
}

/** What this request got: its own pick, the noted one, or the open one. */
function readPick(requestId: string) {
  const isOwn = eq(picks.requestId, requestId);
  const isNoted = sql`coalesce(${picks.id}::text = ${notedPick(requestId)}, false)`;
  return db
    .select({
      archivedAt: picks.archivedAt,
      id: picks.id,
      kind: picks.kind,
      poolSize: picks.poolSize,
      project: picks.project,
      projectId: picks.projectId,
      requestId: picks.requestId,
      revealedAt: picks.revealedAt,
      voidedAt: picks.voidedAt,
    })
    .from(picks)
    .where(or(isOwn, isNoted, isOpen))
    .orderBy(desc(isOwn), desc(isNoted))
    .limit(1);
}

function somePreviews(names: string[]): string[] {
  const start = randomInt(names.length || 1);
  return [...names.slice(start), ...names.slice(0, start)].slice(
    0,
    PREVIEW_COUNT
  );
}

/** The answer for a pick that a request got, or `gone` if it has ended. */
function answerWith(
  pick: Awaited<ReturnType<typeof readPick>>[number],
  requestId: string,
  pool: { id: string; name: string }[]
): StartPickResult {
  if (pick.voidedAt || pick.archivedAt) {
    return {
      message: `That pick was ${pick.voidedAt ? "undone" : "already archived"}. Press again for a new one.`,
      status: "gone",
    };
  }
  return {
    pick: {
      id: pick.id,
      kind: pick.kind,
      poolSize: pick.poolSize,
      project: pick.project,
    },
    previews: somePreviews(
      pool
        .filter((project) => project.id !== pick.projectId)
        .map((project) => project.name)
    ),
    recovered: pick.requestId !== requestId && pick.revealedAt === null,
    status: "picked",
  };
}

/**
 * Draws one project. The same requestId always returns the same pick, and an
 * open pick is returned instead of drawing a second one. If that pick has ended
 * since, the answer is `gone`: nothing is drawn for this requestId any more.
 * `seenId` is the pick the page has already shown: it is closed first, so it
 * cannot come back.
 *
 * `horde` draws only from projects of people who joined in, once per stream.
 */
export async function startPick(
  requestId: string,
  seenId: string | null,
  kind: PickKind = "main"
): Promise<StartPickResult> {
  const admin = await getAdmin();
  if (!admin) {
    return UNAUTHORIZED;
  }

  try {
    const request = uuid.parse(requestId);
    const seen = uuid.nullable().parse(seenId);
    const chosen = pickKind.parse(kind);

    if (chosen === "horde") {
      await db.batch([takeLock(), closeWordForDraw(request, seen)]);
    }

    for (let attempt = 0; attempt < MAX_DRAWS; attempt += 1) {
      // Later attempts depend on what the earlier one found.
      // biome-ignore lint/performance/noAwaitInLoops: retries are sequential
      const pool = await db
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(chosen === "horde" ? and(isInPool, hasJoined) : isInPool)
        .orderBy(asc(projects.id));
      const ticket = pool.length > 0 ? randomInt(pool.length) : 0;
      const drawn = pool.at(ticket);

      const [, , , , [pick], { rows }] = await db.batch([
        takeLock(),
        closePick(seen),
        savePick(
          chosen,
          request,
          admin.id,
          drawn
            ? { projectId: drawn.id, ticket, ticketsTotal: pool.length }
            : null
        ),
        noteOpenPick(request),
        readPick(request),
        db.execute<{ horde_done: boolean }>(
          sql`SELECT ${isHordeDone} AS horde_done`
        ),
      ]);

      if (pick) {
        return answerWith(pick, request, pool);
      }
      if (chosen === "horde" && rows[0].horde_done) {
        return {
          message: "This stream already has its Horde pick.",
          status: "horde_done",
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
        kind: picks.kind,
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

/** The episode that is live now, to ask before archiving during a stream. */
export async function getLiveEpisode(): Promise<number | null> {
  if (!(await isAdmin())) {
    return null;
  }
  const state = await getStreamState();
  return state.phase === "live" ? state.episode.number : null;
}

/**
 * Moves picked projects to the next episode and empties the queue. Refused while
 * a pick is open. With nothing picked it needs `allowNoPicks`, because it then
 * empties the queue without making an episode. While a stream is live it needs
 * that episode's number in `duringEpisode`.
 */
export async function archiveStreamProjects(
  allowNoPicks = false,
  duringEpisode: number | null = null
): Promise<ArchiveResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }

  try {
    const [, , { rows }] = await db.batch([
      takeLock(),
      // The lock of Go live, so a stream cannot start during the check.
      db.execute(sql`SELECT pg_advisory_xact_lock(72003)`),
      db.execute<{
        archived: number;
        episode: number | null;
        is_ready: boolean;
        live_episode: number | null;
        open_picks: number;
        picked: number;
        queued: number;
        wait_seconds: number | null;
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
            -- Archived projects are on the public pages at once. So this waits
            -- until stream viewers have seen the last pick too.
            (
              SELECT ceil(extract(epoch FROM max(${picks.revealedAt}) + ${PUBLIC_DELAY} - now()))::int
              FROM ${picks}
              WHERE ${picks.voidedAt} IS NULL AND ${picks.archivedAt} IS NULL
            ) AS wait_seconds,
            (SELECT count(*)::int FROM ${picks} WHERE ${isOpen}) AS open_picks,
            (SELECT count(*)::int FROM picked) AS picked,
            (SELECT count(*)::int FROM ${projects}) AS queued,
            (SELECT coalesce(max(${reviewedProjects.batch}), 0) + 1 FROM ${reviewedProjects}) AS next_episode,
            (SELECT max(${episodes.number}) FROM ${episodes} WHERE ${episodes.status} = 'live') AS live_episode
        ),
        ready AS (
          SELECT next_episode FROM state
          WHERE open_picks = 0
            AND coalesce(wait_seconds, 0) <= 0
            AND queued > 0
            AND (picked > 0 OR ${allowNoPicks === true}::boolean)
            AND (live_episode IS NULL OR live_episode = ${duringEpisode}::int)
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
        entries_stamped AS (
          UPDATE ${hordeEntries} SET
            archived_at = now(),
            episode_number = (SELECT max(batch) FROM reviewed_insert),
            user_id = NULL
          WHERE ${hordeEntries.archivedAt} IS NULL
            AND EXISTS (SELECT 1 FROM ready)
        ),
        used_word AS (
          -- A word already prepared for the next stream stays.
          DELETE FROM ${hordeWords}
          WHERE ${hordeWords.openedAt} IS NOT NULL
            AND EXISTS (SELECT 1 FROM ready)
        ),
        emptied AS (
          DELETE FROM ${projects} WHERE EXISTS (SELECT 1 FROM ready)
        )
        SELECT
          wait_seconds,
          open_picks,
          picked,
          queued,
          live_episode,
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
    if (result.wait_seconds !== null && result.wait_seconds > 0) {
      const { wait_seconds: seconds } = result;
      return {
        message: `Stream viewers see the last pick a little later. Nothing was archived yet. Try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`,
        status: "error",
      };
    }
    if (result.queued === 0) {
      return { status: "empty" };
    }
    if (result.live_episode !== null && result.live_episode !== duringEpisode) {
      return { episode: result.live_episode, status: "live" };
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
