"use server";

import { sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { hordeEntries, hordeWords, projects } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import { auth } from "@/lib/auth";
import { checkGitHubAccount } from "@/lib/github-account";
import {
  cleanWord,
  HORDE_MINUTES,
  type HordeActionResult,
  hordeWord,
  type JoinHordeInput,
  type JoinHordeReason,
  type JoinHordeResult,
} from "@/lib/horde-rules";
import { parseRepoUrl } from "@/lib/project-rules";
import { createRecentLimit } from "@/lib/recent-limit";
import { isMissingTable } from "@/server/pick-queries";
import { isRepo } from "@/server/project-queries";

const MAX_WRONG_WORDS = 5;
const takeGuess = createRecentLimit(MAX_WRONG_WORDS);

const joinInput = z.object({ githubRepoUrl: z.string(), word: cleanWord });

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

/** Opens the word for people to type. Pressing again changes nothing. */
export async function openHordeWord(): Promise<HordeActionResult> {
  return await change(async () => {
    const [, , { rows }] = await db.batch([
      takeLock(),
      db.execute(sql`
        UPDATE ${hordeWords} SET
          opened_at = clock_timestamp(),
          closes_at = clock_timestamp() + make_interval(mins => ${HORDE_MINUTES}::int)
        WHERE ${isWordOpen} IS NOT TRUE
      `),
      db.execute(sql`SELECT 1 FROM ${hordeWords}`),
    ]);
    return rows.length > 0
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

interface JoinCheck {
  added: boolean;
  is_open: boolean;
  is_right: boolean;
  mine: string | null;
  project: string | null;
  taken: boolean;
  [column: string]: unknown;
}

/** Checks everything in one statement and, with `save`, also adds the entry. */
const checkJoin = (
  userId: string,
  word: string,
  repoUrl: string | null,
  save: boolean
) =>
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
      WHERE ${save}::boolean
        AND open_word.is_right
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

/** About the word. Comes first, so nobody can probe the queue without it. */
function findWordProblem(check: JoinCheck): JoinHordeResult | null {
  if (!check.is_open) {
    return refuse("closed", "No secret word is open right now.");
  }
  return check.is_right
    ? null
    : refuse("wrong_word", "That is not the secret word.");
}

/** Why the entry was not added, although the word was right. */
function findEntryProblem(check: JoinCheck): JoinHordeResult {
  if (!check.project) {
    return refuse(
      "not_in_queue",
      "This project is not in the queue. Submit it first, then join in."
    );
  }
  if (check.mine === check.project) {
    return { ok: true };
  }
  if (check.mine) {
    return refuse(
      "person_already_in",
      "You already joined in with another project this stream."
    );
  }
  return check.taken
    ? refuse("project_already_in", "This project is already in the Horde draw.")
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
  const parsed = joinInput.safeParse(input);
  if (!parsed.success) {
    return refuse("error", "Check the form and try again.");
  }

  const { githubRepoUrl, word } = parsed.data;
  const userId = session.user.id;
  const repoUrl = parseRepoUrl(githubRepoUrl);
  // Taken before looking, so many guesses at once cannot slip through.
  const guess = takeGuess(userId);

  try {
    const { rows: first } = await checkJoin(
      userId,
      guess ? word : "",
      repoUrl,
      false
    );
    if (!guess && first[0].is_open) {
      return refuse(
        "too_many_tries",
        "Too many wrong words. Try again in 10 minutes."
      );
    }
    // Only wrong words count as guesses.
    if (first[0].is_right || !first[0].is_open || !word) {
      guess?.release();
    }
    const problem = findWordProblem(first[0]);
    if (problem) {
      return problem;
    }

    const account = await checkGitHubAccount(userId, "join in");
    if (!account.ok) {
      return account.isRefused
        ? refuse("account", account.message)
        : refuse(
            "error",
            "GitHub could not be checked. Try again, or sign in again."
          );
    }

    // Everything is checked again under the lock: the word may be closed now.
    const [, { rows }] = await db.batch([
      takeLock(),
      checkJoin(userId, word, repoUrl, true),
    ]);
    if (!rows[0].added) {
      return findWordProblem(rows[0]) ?? findEntryProblem(rows[0]);
    }
    refresh();
    return { ok: true };
  } catch (error) {
    guess?.release();
    return refuse("error", failureMessage(error));
  }
}
