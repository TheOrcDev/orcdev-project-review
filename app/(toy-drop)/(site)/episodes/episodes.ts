import type { SelectReviewedProject } from "@/db/schema";
import type { Episode as StreamEpisode } from "@/server/episode-queries";
import type { PublicRound } from "@/server/round-queries";
import { streamLinks } from "./recordings";

export interface EpisodeProject {
  id: string;
  name: string;
  /** Short address to show and search, for example "orcdev/tiny-tusk". */
  repo: string;
  url: string;
}

export interface Episode {
  number: number;
  projects: EpisodeProject[];
  /** Null without a round, before it opens, and until the winner is known. */
  vote: "open" | "winner" | null;
  /** Empty until the video is added in admin. */
  watch: { name: string; url: string }[];
}

const PROTOCOL_RE = /^https?:\/\//i;
const GITHUB_RE = /^(https?:\/\/)?(www\.)?github\.com\//i;
const TRAILING_SLASH_RE = /\/+$/;
const SEPARATORS_RE = /[\s_-]+/g;

/** Keeps the order the episodes come in, and sorts each one's projects by name. */
export function groupByEpisode(
  projects: Pick<
    SelectReviewedProject,
    "batch" | "githubRepoUrl" | "id" | "name"
  >[],
  streams: StreamEpisode[],
  rounds: PublicRound[],
  now: number
): Episode[] {
  const episodes = new Map<number, EpisodeProject[]>();

  for (const { batch, githubRepoUrl, id, name } of projects) {
    const url = PROTOCOL_RE.test(githubRepoUrl)
      ? githubRepoUrl
      : `https://${githubRepoUrl}`;
    const project = { id, name, repo: shortAddress(url), url };
    episodes.set(batch, [...(episodes.get(batch) ?? []), project]);
  }

  return [...episodes].map(([number, episodeProjects]) => ({
    number,
    projects: episodeProjects.sort((a, b) => a.name.localeCompare(b.name)),
    vote: voteState(
      rounds.find((round) => round.episode === number),
      now
    ),
    watch: streams
      // The links of a planned stream are a draft, not for visitors yet.
      .filter(
        (stream) => stream.number === number && stream.status !== "planned"
      )
      .flatMap(streamLinks),
  }));
}

function voteState(
  round: PublicRound | undefined,
  now: number
): Episode["vote"] {
  if (!round) {
    return null;
  }
  if (round.hasWinner) {
    return "winner";
  }
  return Date.parse(round.opensAt) <= now && now <= Date.parse(round.closesAt)
    ? "open"
    : null;
}

/** Finds projects by name or GitHub address. "Tiny tusk" also finds "tiny-tusk". */
export function searchEpisodes(episodes: Episode[], search: string): Episode[] {
  const wanted = simplify(shortAddress(search.trim()));
  if (!wanted) {
    return episodes;
  }

  return episodes
    .map((episode) => ({
      ...episode,
      projects: episode.projects.filter(
        ({ name, repo }) =>
          simplify(name).includes(wanted) || simplify(repo).includes(wanted)
      ),
    }))
    .filter((episode) => episode.projects.length > 0);
}

export function countOf(count: number, what: string): string {
  return `${count} ${what}${count === 1 ? "" : "s"}`;
}

/** "orcdev/tiny-tusk", also for older rows with another spelling. */
export function shortAddress(url: string): string {
  return url
    .replace(GITHUB_RE, "")
    .replace(PROTOCOL_RE, "")
    .replace(TRAILING_SLASH_RE, "");
}

function simplify(text: string): string {
  return text.toLowerCase().replace(SEPARATORS_RE, "");
}
