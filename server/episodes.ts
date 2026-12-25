"use server";

import { eq, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { db } from "@/db/drizzle";
import { episodes, reviewedProjects } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import {
  hasErrorCode,
  isMissingTable,
  UNIQUE_VIOLATION,
} from "@/lib/db-errors";
import {
  type EpisodeField,
  type EpisodeInput,
  type EpisodeResult,
  type EpisodeStatus,
  episodeNumber,
  episodeRules,
  episodeStatus,
} from "@/lib/episode-rules";
import { EPISODES_TAG, getNextEpisodeNumber } from "@/server/episode-queries";

/** Going live again within this time continues the same stream. */
const SAME_STREAM_MS = 12 * 60 * 60 * 1000;

const UNAUTHORIZED: EpisodeResult = {
  message: "You are signed out. Sign in again to continue.",
  ok: false,
};

const ANOTHER_IS_LIVE: EpisodeResult = {
  message: "Another episode is still live. End that stream first.",
  ok: false,
};

function failure(error: unknown): EpisodeResult {
  if (hasErrorCode(error, UNIQUE_VIOLATION)) {
    return ANOTHER_IS_LIVE;
  }
  console.error("Saving an episode failed", error);
  return {
    message: isMissingTable(error)
      ? "The episodes table does not exist yet. Nothing was changed."
      : "The episode could not be saved. Try again.",
    ok: false,
  };
}

/**
 * Saves date and links, and adds the episode if it is new. Keeps the status. A
 * form from before Go live or End stream cannot replace the real start.
 */
export async function saveEpisode(input: EpisodeInput): Promise<EpisodeResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }

  const parsed = episodeRules.safeParse(input);
  if (!parsed.success) {
    const fields: Partial<Record<EpisodeField, string>> = {};
    for (const { message, path } of parsed.error.issues) {
      const field = episodeRules.keyof().safeParse(path[0]);
      if (field.success) {
        fields[field.data] ??= message;
      }
    }
    return {
      fields,
      message: Object.values(fields)[0] ?? "Check the form and try again.",
      ok: false,
    };
  }

  const { number, shownStatus, startsAt, ...links } = parsed.data;
  const start = startsAt ? new Date(startsAt) : null;
  const isEdited = startsAt !== undefined;
  let stored: { startsAt: Date | null };

  try {
    [stored] = await db
      .insert(episodes)
      .values({
        ...links,
        number,
        startsAt: start,
        // An episode that already has reviewed projects is a past one.
        status: sql`CASE WHEN EXISTS (
          SELECT 1 FROM ${reviewedProjects} WHERE ${reviewedProjects.batch} >= ${number}
        ) THEN 'ended' ELSE 'planned' END`,
      })
      .onConflictDoUpdate({
        set: {
          ...links,
          startsAt: isEdited
            ? sql`CASE
                WHEN ${episodes.status} = ${shownStatus} THEN ${start?.toISOString() ?? null}::timestamp
                ELSE ${episodes.startsAt}
              END`
            : sql`${episodes.startsAt}`,
          updatedAt: sql`now()`,
        },
        target: episodes.number,
      })
      .returning({ startsAt: episodes.startsAt });
  } catch (error) {
    return failure(error);
  }

  updateTag(EPISODES_TAG);
  const keptStart = isEdited && stored.startsAt?.getTime() !== start?.getTime();
  return { keptStart, ok: true };
}

/**
 * `startsAt` becomes real once a stream runs, because the landing page counts
 * from it. A planned date still ahead is kept while live, so going back to
 * `planned` after a slip restores it. Ending the stream then replaces it.
 */
function realStart(next: EpisodeStatus, date: Date) {
  const { startsAt, status } = episodes;
  const now = sql`${date.toISOString()}::timestamp`;
  const recent = sql`${new Date(date.getTime() - SAME_STREAM_MS).toISOString()}::timestamp`;

  if (next === "live") {
    return sql`CASE
      WHEN ${status} = 'live' OR ${startsAt} > ${now} THEN ${startsAt}
      WHEN ${status} = 'ended' AND ${startsAt} >= ${recent} THEN ${startsAt}
      ELSE ${now}
    END`;
  }
  if (next === "ended") {
    return sql`CASE
      WHEN ${startsAt} <= ${now} THEN ${startsAt}
      WHEN ${status} = 'live' THEN ${now}
      -- Cancelled before it ran: it never started.
      ELSE NULL
    END`;
  }
  return sql`${startsAt}`;
}

/**
 * Why this episode should not go live now, or null. The Orc Machine numbers its
 * archive by itself: under another number than the stream, the projects and the
 * recording end up at different episodes.
 */
async function findGoLiveProblem(
  number: number,
  anyNumber: boolean
): Promise<EpisodeResult | null> {
  const [archivesAs, [live]] = await Promise.all([
    getNextEpisodeNumber(),
    db
      .select({ number: episodes.number })
      .from(episodes)
      .where(eq(episodes.status, "live")),
  ]);
  if (live && live.number !== number) {
    return ANOTHER_IS_LIVE;
  }
  if (live || anyNumber === true || archivesAs === number) {
    return null;
  }
  return {
    archivesAs,
    message: `Not live yet. The Orc Machine will archive the next picks as episode ${archivesAs}, not ${number}. Choose episode ${archivesAs}, or press again to go live anyway.`,
    ok: false,
  };
}

/**
 * Go live (`live`), End stream (`ended`), or back to `planned` after a slip.
 * Adds the episode if it is new. Only one episode can be live. Going live with
 * another number than the next archive gets needs `anyNumber`. `details` are
 * saved too, but only once it is clear that this episode is the right one.
 */
export async function setEpisodeStatus(
  number: number,
  status: EpisodeStatus,
  anyNumber = false,
  details: EpisodeInput | null = null
): Promise<EpisodeResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }

  const parsedNumber = episodeNumber.safeParse(number);
  const parsedStatus = episodeStatus.safeParse(status);
  if (!(parsedNumber.success && parsedStatus.success)) {
    return { message: "Choose an episode and a status.", ok: false };
  }

  const next = parsedStatus.data;
  const now = new Date();
  let keptStart: boolean | undefined;

  try {
    const problem =
      next === "live"
        ? await findGoLiveProblem(parsedNumber.data, anyNumber)
        : null;
    if (problem) {
      return problem;
    }
    if (details) {
      const saved = await saveEpisode({ ...details, number });
      if (!saved.ok) {
        return saved;
      }
      ({ keptStart } = saved);
    }

    // Changes wait for each other. Otherwise a double click on a new episode
    // hits the rule for one live episode before it finds its own row.
    await db.batch([
      db.execute(sql`SELECT pg_advisory_xact_lock(72003)`),
      db
        .insert(episodes)
        .values({
          number: parsedNumber.data,
          startsAt: next === "live" ? now : null,
          status: next,
        })
        .onConflictDoUpdate({
          set: {
            startsAt: realStart(next, now),
            status: next,
            updatedAt: sql`now()`,
          },
          target: episodes.number,
        }),
    ]);
  } catch (error) {
    return failure(error);
  }

  updateTag(EPISODES_TAG);
  return { keptStart, ok: true };
}
