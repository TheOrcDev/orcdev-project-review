"use server";

import { sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { db } from "@/db/drizzle";
import { episodes, reviewedProjects } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import { hasErrorCode, MISSING_TABLE, UNIQUE_VIOLATION } from "@/lib/db-errors";
import {
  type EpisodeField,
  type EpisodeInput,
  type EpisodeResult,
  type EpisodeStatus,
  episodeNumber,
  episodeRules,
  episodeStatus,
} from "@/lib/episode-rules";
import { EPISODES_TAG } from "@/server/episode-queries";

/** A planned date older than this is a leftover, not the start of the stream. */
const LATE_START_MS = 12 * 60 * 60 * 1000;

const UNAUTHORIZED: EpisodeResult = {
  message: "You are signed out. Sign in again to continue.",
  ok: false,
};

function failure(error: unknown): EpisodeResult {
  if (hasErrorCode(error, UNIQUE_VIOLATION)) {
    return {
      message: "Another episode is still live. End that stream first.",
      ok: false,
    };
  }
  console.error("Saving an episode failed", error);
  return {
    message: hasErrorCode(error, MISSING_TABLE)
      ? "The episodes table does not exist yet. Nothing was changed."
      : "The episode could not be saved. Try again.",
    ok: false,
  };
}

/** Saves date and links, and adds the episode if it is new. Keeps the status. */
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

  const { number, startsAt, ...links } = parsed.data;
  const details = {
    ...links,
    startsAt: startsAt ? new Date(startsAt) : null,
  };

  try {
    await db
      .insert(episodes)
      .values({
        ...details,
        number,
        // An episode that already has reviewed projects is a past one.
        status: sql`CASE WHEN EXISTS (
          SELECT 1 FROM ${reviewedProjects} WHERE ${reviewedProjects.batch} >= ${number}
        ) THEN 'ended' ELSE 'planned' END`,
      })
      .onConflictDoUpdate({
        set: { ...details, updatedAt: sql`now()` },
        target: episodes.number,
      });
  } catch (error) {
    return failure(error);
  }

  updateTag(EPISODES_TAG);
  return { ok: true };
}

/**
 * Go live (`live`), End stream (`ended`), or back to `planned` after a slip.
 * Adds the episode if it is new. Only one episode can be live.
 */
export async function setEpisodeStatus(
  number: number,
  status: EpisodeStatus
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
  const now = Date.now();
  const leftover = new Date(now - LATE_START_MS).toISOString();
  // Going live without a usable planned date means it starts now.
  const startsAt = next === "live" ? new Date(now) : null;

  try {
    await db
      .insert(episodes)
      .values({ number: parsedNumber.data, startsAt, status: next })
      .onConflictDoUpdate({
        set: {
          startsAt: sql`CASE
            WHEN ${episodes.startsAt} >= ${leftover}::timestamp THEN ${episodes.startsAt}
            ELSE coalesce(excluded.starts_at, ${episodes.startsAt})
          END`,
          status: next,
          updatedAt: sql`now()`,
        },
        target: episodes.number,
      });
  } catch (error) {
    return failure(error);
  }

  updateTag(EPISODES_TAG);
  return { ok: true };
}
