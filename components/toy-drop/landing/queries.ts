import "server-only";
import { asc, count, desc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db/drizzle";
import { records, reviewedProjects } from "@/db/schema";
import { countPublicPool, getLatestPicks } from "@/server/pick-queries";

const PROJECTS_TAG = "projects";
const PACKS = 4;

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

/**
 * The queue and the newest picks. Both queries keep a pick back until about 30
 * seconds after its reveal, so the page never tells viewers before the stream.
 */
export async function getQueue() {
  "use cache";
  cacheTag(PROJECTS_TAG);
  cacheLife({ expire: 300, revalidate: 10, stale: 30 });

  const [waiting, picks] = await Promise.all([
    countPublicPool(),
    getLatestPicks(PACKS),
  ]);

  return {
    picks: picks.map(
      ({ id, project }): ShownPick => ({
        description: project.description,
        id,
        label: "Picked this stream",
        name: project.name,
        repoUrl: repoUrl(project.githubRepoUrl),
      })
    ),
    waiting,
  };
}

/** Past episodes, newest first, with some picks from the latest one. */
export async function getEpisodes() {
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
