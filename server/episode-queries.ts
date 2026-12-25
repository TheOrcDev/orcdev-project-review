import "server-only";
import { desc, max } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { db } from "@/db/drizzle";
import { episodes, reviewedProjects } from "@/db/schema";
import { isMissingTable } from "@/lib/db-errors";
import type { EpisodeStatus } from "@/lib/episode-rules";
import { LATE_MS } from "@/lib/stream-times";

export const EPISODES_TAG = "episodes";
const PROJECTS_TAG = "projects";

/** How long the landing page looks back at a stream, from `startsAt`. */
const AFTER_STREAM_MS = 3 * 24 * 60 * 60 * 1000;

export interface Episode {
  number: number;
  /** ISO time, or null when there is no date. */
  startsAt: string | null;
  status: EpisodeStatus;
  twitchUrl: string | null;
  xUrl: string | null;
  youtubeUrl: string | null;
}

export type StreamState =
  | { next: Episode | null; phase: "before" }
  | { episode: Episode; phase: "live" }
  | { episode: Episode; next: Episode | null; phase: "after" };

/** All stored episodes, newest first. Older ones can be missing. */
export const getEpisodes = unstable_cache(
  async (): Promise<Episode[]> => {
    try {
      const rows = await db
        .select()
        .from(episodes)
        .orderBy(desc(episodes.number));
      return rows.map((row) => ({
        number: row.number,
        startsAt: row.startsAt?.toISOString() ?? null,
        status: row.status,
        twitchUrl: row.twitchUrl,
        xUrl: row.xUrl,
        youtubeUrl: row.youtubeUrl,
      }));
    } catch (error) {
      // Public pages must keep working until the table is created.
      if (isMissingTable(error)) {
        return [];
      }
      throw error;
    }
  },
  ["episodes"],
  { revalidate: 60, tags: [EPISODES_TAG] }
);

/**
 * Every archived project, newest episode first, with only what the Episodes
 * page shows. Archiving a stream updates the tag, so the list is new at once.
 */
export const getReviewedProjects = unstable_cache(
  () =>
    db
      .select({
        batch: reviewedProjects.batch,
        githubRepoUrl: reviewedProjects.githubRepoUrl,
        id: reviewedProjects.id,
        name: reviewedProjects.name,
      })
      .from(reviewedProjects)
      .orderBy(desc(reviewedProjects.batch)),
  ["reviewed-projects"],
  { revalidate: 3600, tags: [PROJECTS_TAG] }
);

/** What the hero shows, worked out from stored episodes and the time. */
export function toStreamState(
  all: Episode[],
  now: number,
  /** The episode the next archive makes: older ones are over, live or not. */
  nextNumber: number
): StreamState {
  const live = all.find((episode) => episode.status === "live");
  if (live) {
    return { episode: live, phase: "live" };
  }

  const startOf = (episode: Episode) =>
    episode.startsAt ? Date.parse(episode.startsAt) : Number.NaN;
  // A planned stream may start late, so it stays the next one for a while.
  const next =
    all
      .filter(
        (episode) =>
          episode.status === "planned" &&
          episode.number >= nextNumber &&
          startOf(episode) > now - LATE_MS
      )
      .sort((a, b) => startOf(a) - startOf(b))
      .at(0) ?? null;
  const ended = all.find(
    (episode) =>
      episode.status === "ended" &&
      startOf(episode) <= now &&
      startOf(episode) > now - AFTER_STREAM_MS
  );

  return ended
    ? { episode: ended, next, phase: "after" }
    : { next, phase: "before" };
}

/** Depends on the time, so call it inside a Suspense boundary. */
export async function getStreamState(): Promise<StreamState> {
  await connection();
  const [all, reviewed] = await Promise.all([
    getEpisodes(),
    // Newest episode first. Without it, only an archived one may show longer.
    getReviewedProjects().catch(() => []),
  ]);
  return toStreamState(all, Date.now(), (reviewed.at(0)?.batch ?? 0) + 1);
}

/** The number archiving will give to the picks of the current stream. */
export async function getNextEpisodeNumber(): Promise<number> {
  const [row] = await db
    .select({ latest: max(reviewedProjects.batch) })
    .from(reviewedProjects);
  return (row?.latest ?? 0) + 1;
}
