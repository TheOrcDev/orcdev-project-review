"use server";

import { sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import { hordeEntries, hordeWords, projects } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import { auth } from "@/lib/auth";
import { checkGitHubAccount } from "@/lib/github-account";
import {
  HORDE_MINUTES,
  type HordeActionResult,
  hordeWord,
  type JoinHordeInput,
  type JoinHordeReason,
  type JoinHordeResult,
  joinHordeRules,
} from "@/lib/horde-rules";
import { parseRepoUrl } from "@/lib/project-rules";
import { createRecentLimit, type Place } from "@/lib/recent-limit";
import { isHordeDone, isMissingTable } from "@/server/pick-queries";
import { isRepo } from "@/server/project-queries";

const MAX_WRONG_WORDS = 5;
/** Counts over the whole time a word is open. */
const takeGuess = createRecentLimit(MAX_WRONG_WORDS, HORDE_MINUTES);

const UNAUTHORIZED: HordeActionResult = {
  message: "You are signed out. Sign in again to continue.",
  ok: false,
};

/** Never logs the error itself: a failed query carries the word with it. */
function failureMessage(error: unknown): string {
  const isMissing = isMissingTable(error);
  console.error(
    `Horde action failed: ${isMissing ? "table missing" : "database or network"}`
  );
  return isMissing
    ? "The Horde tables do not exist yet. Nothing was changed."
    : "That did not work. Try again.";
}

/** The lock of the picks, because a draw and the archive use the entries. */
const takeLock = () => db.execute(sql`SELECT pg_advisory_xact_lock(72001)`);
const isWordOpen = sql`${hordeWords.closesAt} > clock_timestamp()`;

/** Runs one admin change and refreshes the page. */
async function change(
  run: () => Promise<HordeActionResult>
): Promise<HordeActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  try {
    const result = await run();
    refresh();
    return result;
  } catch (error) {
    return { message: failureMessage(error), ok: false };
  }
}

/** Prepares the word, best before the stream. Replaces the old one. */
export async function saveHordeWord(word: string): Promise<HordeActionResult> {
  return await change(async () => {
    const parsed = hordeWord.safeParse(word);
    if (!parsed.success) {
      return { message: parsed.error.issues[0].message, ok: false };
    }
    await db.batch([
      takeLock(),
      db.delete(hordeWords),
      db.insert(hordeWords).values({ word: parsed.data }),
    ]);
    return { ok: true };
  });
}

/**
 * Opens the word for people to type. Pressing again changes nothing. Not after
 * the Horde pick: nobody who joins then could be drawn.
 */
export async function openHordeWord(): Promise<HordeActionResult> {
  return await change(async () => {
    const [, , { rows }] = await db.batch([
      takeLock(),
      db.execute(sql`
        UPDATE ${hordeWords} SET
          opened_at = clock_timestamp(),
          closes_at = clock_timestamp() + make_interval(mins => ${HORDE_MINUTES}::int)
        WHERE ${isWordOpen} IS NOT TRUE AND NOT ${isHordeDone}
      `),
      db.execute<{ has_word: boolean; is_done: boolean }>(sql`
        SELECT
          EXISTS (SELECT 1 FROM ${hordeWords}) AS has_word,
          ${isHordeDone} AS is_done
      `),
    ]);
    if (rows[0].is_done) {
      return {
        message: "This stream already has its Horde pick.",
        ok: false,
      };
    }
    return rows[0].has_word
      ? { ok: true }
      : { message: "Save a secret word first.", ok: false };
  });
}

export async function closeHordeWord(): Promise<HordeActionResult> {
  return await change(async () => {
    await db.batch([
      takeLock(),
      db.execute(sql`
        UPDATE ${hordeWords} SET closes_at = clock_timestamp()
        WHERE ${isWordOpen}
      `),
    ]);
    return { ok: true };
  });
}

/**
 * The word, for OrcDev to show while it is open. Null at any other time and for
 * everybody else. Call it only when the button is pressed.
 */
export async function getOpenHordeWord(): Promise<string | null> {
  if (!(await isAdmin())) {
    return null;
  }
  try {
    const [row] = await db
      .select({ word: hordeWords.word })
      .from(hordeWords)
      .where(isWordOpen);
    return row?.word ?? null;
  } catch (error) {
    failureMessage(error);
    return null;
  }
}

/** What can be told before the word: about the word's time and this person. */
async function readOwnState(userId: string, repoUrl: string | null) {
  const { rows } = await db.execute<{
    has_entered: boolean;
    is_open: boolean;
    is_same: boolean;
  }>(sql`
    WITH mine AS (
      SELECT ${repoUrl ? isRepo(repoUrl) : sql`false`} AS is_same
      FROM ${hordeEntries}
      JOIN ${projects} ON ${projects.id} = ${hordeEntries.projectId}
      WHERE ${hordeEntries.userId} = ${userId}
        AND ${hordeEntries.archivedAt} IS NULL
    )
    SELECT
      EXISTS (SELECT 1 FROM ${hordeWords} WHERE ${isWordOpen}) AS is_open,
      EXISTS (SELECT 1 FROM mine) AS has_entered,
      EXISTS (SELECT 1 FROM mine WHERE is_same) AS is_same
  `);
  return rows[0];
}

interface JoinCheck {
  added: boolean;
  is_open: boolean;
  is_right: boolean;
  mine: string | null;
  project: string | null;
  taken: boolean;
  [column: string]: unknown;
}

/** Checks everything and adds the entry, in one statement under the lock. */
const addEntry = (userId: string, word: string, repoUrl: string | null) =>
  db.execute<JoinCheck>(sql`
    WITH open_word AS (
      SELECT ${hordeWords.word} = ${word} AS is_right
      FROM ${hordeWords} WHERE ${isWordOpen}
    ),
    wanted AS (
      -- Also when it was picked already: the answer must not give that away.
      SELECT ${projects.id} AS id FROM ${projects}
      WHERE ${repoUrl ? isRepo(repoUrl) : sql`false`}
        AND ${projects.resetDate} IS NULL
      LIMIT 1
    ),
    current_entries AS (
      SELECT ${hordeEntries.projectId} AS project_id, ${hordeEntries.userId} AS user_id
      FROM ${hordeEntries} WHERE ${hordeEntries.archivedAt} IS NULL
    ),
    added AS (
      INSERT INTO ${hordeEntries} (project_id, user_id, way)
      SELECT wanted.id, ${userId}, 'secret_word'
      FROM wanted, open_word
      WHERE open_word.is_right
        AND NOT EXISTS (
          SELECT 1 FROM current_entries
          WHERE project_id = wanted.id OR user_id = ${userId}
        )
      RETURNING id
    )
    SELECT
      EXISTS (SELECT 1 FROM open_word) AS is_open,
      coalesce((SELECT is_right FROM open_word), false) AS is_right,
      (SELECT id::text FROM wanted) AS project,
      (SELECT project_id::text FROM current_entries WHERE user_id = ${userId}) AS mine,
      EXISTS (
        SELECT 1 FROM current_entries, wanted WHERE project_id = wanted.id
      ) AS taken,
      EXISTS (SELECT 1 FROM added) AS added
  `);

const refuse = (reason: JoinHordeReason, message: string): JoinHordeResult => ({
  message,
  ok: false,
  reason,
});
const CLOSED = refuse("closed", "No secret word is open right now.");
const PERSON_IN = refuse(
  "person_already_in",
  "You already joined in with another project this stream."
);

/**
 * Why the entry was not added. In this order, so an answer about a project is
 * only for people who know the word and have not joined in yet. Otherwise it
 * would tell what is in the queue.
 */
function explain(check: JoinCheck): JoinHordeResult {
  if (!check.is_open) {
    return CLOSED;
  }
  if (!check.is_right) {
    return refuse("wrong_word", "That is not the secret word.");
  }
  if (check.mine) {
    return check.mine === check.project ? { ok: true } : PERSON_IN;
  }
  if (!check.project) {
    return refuse(
      "not_in_queue",
      "This project is not in the queue. Submit it first, then join in."
    );
  }
  return check.taken
    ? refuse("project_already_in", "This project is already in the Horde pick.")
    : refuse("error", "That did not work. Try again.");
}

/** Enters a queued project for this stream's Horde pick. */
export async function joinHorde(
  input: JoinHordeInput
): Promise<JoinHordeResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return refuse("signed_out", "Sign in with GitHub to join in.");
  }
  const parsed = joinHordeRules.safeParse(input);
  if (!parsed.success) {
    return refuse("error", "Check the form and try again.");
  }

  const { word } = parsed.data;
  const userId = session.user.id;
  const repoUrl = parseRepoUrl(parsed.data.githubRepoUrl);
  let guess: Place | null = null;

  try {
    const own = await readOwnState(userId, repoUrl);
    if (!own.is_open) {
      return CLOSED;
    }
    if (own.has_entered) {
      return own.is_same ? { ok: true } : PERSON_IN;
    }
    if (!word) {
      return refuse("wrong_word", "Type the secret word.");
    }

    // Taken before looking, so many guesses at once cannot slip through.
    guess = takeGuess(userId);
    if (!guess) {
      return refuse(
        "too_many_tries",
        `Too many wrong words. Try again in ${HORDE_MINUTES} minutes.`
      );
    }

    // Before the word, so a throwaway account cannot find out if it is right.
    const account = await checkGitHubAccount(userId, "join in");
    if (!account.ok) {
      guess.release();
      return account.isRefused
        ? refuse("account", account.message)
        : refuse(
            "error",
            "GitHub could not be checked. Try again, or sign in again."
          );
    }

    const [, { rows }] = await db.batch([
      takeLock(),
      addEntry(userId, word, repoUrl),
    ]);
    const [check] = rows;
    if (check.is_right || !check.is_open) {
      // Only wrong words count as guesses.
      guess.release();
    }
    if (!check.added) {
      return explain(check);
    }
    refresh();
    return { ok: true };
  } catch (error) {
    guess?.release();
    return refuse("error", failureMessage(error));
  }
}
