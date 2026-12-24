import "server-only";
import { and, asc, count, desc, eq, gte, lte } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db/drizzle";
import {
  episodes as episodesTable,
  records,
  reviewedProjects,
  votingRounds,
} from "@/db/schema";
import { hasErrorCode, MISSING_TABLE } from "@/lib/db-errors";
import {
  EPISODES_TAG,
  type Episode,
  type StreamState,
  toStreamState,
} from "@/server/episode-queries";
import { countPublicPool, getLatestPicks } from "@/server/pick-queries";

const PROJECTS_TAG = "projects";
const PACKS = 4;
/** The whole stream, because the page also shows how many there are. */
const ALL_PICKS = 2_147_483_647;
/** Longer than a visitor can get an older copy of the page, see cacheLife. */
const SOON_MS = 6 * 60 * 1000;

export interface ShownPick {
  description: string;
  id: string;
  label: string;
  name: string;
  repoUrl: string;
}

const PROTOCOL_RE = /^https?:\/\//i;

/** Addresses are stored as people typed them: with https, http or neither. */
function repoUrl(url: string): string {
  return `https://${url.replace(PROTOCOL_RE, "")}`;
}

async function isVotingOpen(episode: number, now: Date): Promise<boolean> {
  const rounds = await db
    .select({ id: votingRounds.id })
    .from(votingRounds)
    .where(
      and(
        eq(votingRounds.batch, episode),
        lte(votingRounds.opensAt, now),
        gte(votingRounds.closesAt, now)
      )
    )
    .limit(1);
  return rounds.length > 0;
}

/**
 * Read here and not through getEpisodes(), which keeps its own copy for a
 * minute: a cache inside this one would show an old state for longer.
 */
async function readEpisodes(): Promise<Episode[]> {
  try {
    const rows = await db
      .select()
      .from(episodesTable)
      .orderBy(desc(episodesTable.number));
    return rows.map((row) => ({
      number: row.number,
      startsAt: row.startsAt?.toISOString() ?? null,
      status: row.status,
      twitchUrl: row.twitchUrl,
      xUrl: row.xUrl,
      youtubeUrl: row.youtubeUrl,
    }));
  } catch (error) {
    // The page must keep working until the table is created.
    if (hasErrorCode(error, MISSING_TABLE)) {
      return [];
    }
    throw error;
  }
}

/** The Horde pick is named only here, with the pick, after the public delay. */
function pickLabel(kind: "horde" | "main", state: StreamState): string {
  if (state.phase === "after") {
    const { number } = state.episode;
    return kind === "horde"
      ? `Horde pick, episode ${number}`
      : `Episode ${number}`;
  }
  return kind === "horde" ? "Horde pick, this stream" : "Picked this stream";
}

/**
 * Everything that changes around a stream. Shared by all visitors for 10
 * seconds, and refreshed at once by Go live, End stream, undo and archive.
 *
 * The queue and the picks keep a pick back until about 30 seconds after its
 * reveal, so the page never tells viewers before the stream does.
 */
export async function getStream() {
  "use cache";
  cacheTag(PROJECTS_TAG, EPISODES_TAG);
  cacheLife({ expire: 300, revalidate: 10, stale: 30 });

  const now = new Date();
  const [waiting, picks, episodes] = await Promise.all([
    countPublicPool(),
    getLatestPicks(ALL_PICKS),
    readEpisodes(),
  ]);
  const state = toStreamState(episodes, now.getTime());

  const nextStart = state.phase === "live" ? null : state.next?.startsAt;

  return {
    nextIsSoon: nextStart
      ? Date.parse(nextStart) - now.getTime() < SOON_MS
      : false,
    pickCount: picks.length,
    picks: picks.slice(0, PACKS).map(
      ({ id, kind, project }): ShownPick => ({
        description: project.description,
        id,
        label: pickLabel(kind, state),
        name: project.name,
        repoUrl: repoUrl(project.githubRepoUrl),
      })
    ),
    state,
    votingOpen:
      state.phase === "after" &&
      (await isVotingOpen(state.episode.number, now)),
    waiting,
  };
}

/** Past episodes, newest first, with some picks from the latest one. */
export async function getShelf() {
  "use cache";
  cacheTag(PROJECTS_TAG);
  cacheLife("hours");

  const [episodes, [record]] = await Promise.all([
    db
      .select({ number: reviewedProjects.batch, projects: count() })
      .from(reviewedProjects)
      .groupBy(reviewedProjects.batch)
      .orderBy(desc(reviewedProjects.batch)),
    db.select().from(records).limit(1),
  ]);
  const latest = episodes.at(0);
  const latestProjects = latest
    ? await db
        .select()
        .from(reviewedProjects)
        .where(eq(reviewedProjects.batch, latest.number))
        .orderBy(asc(reviewedProjects.createdAt), asc(reviewedProjects.name))
        .limit(PACKS)
    : [];

  return {
    episodes,
    latestPicks: latestProjects.map(
      (project): ShownPick => ({
        description: project.description,
        id: project.id,
        label: `Episode ${project.batch}`,
        name: project.name,
        repoUrl: repoUrl(project.githubRepoUrl),
      })
    ),
    record: record?.highestProjectCount ?? 0,
  };
}
