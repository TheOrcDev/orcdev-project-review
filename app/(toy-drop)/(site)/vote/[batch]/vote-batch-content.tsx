import { and, count, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { TextLink } from "@/components/toy-drop/text-link";
import { db } from "@/db/drizzle";
import {
  accounts,
  reviewedProjects,
  type SelectVotingRound,
  votes,
  votingRounds,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { parseEpisodeNumber } from "@/lib/episode-rules";
import { getEpisodes } from "@/server/episode-queries";
import { streamLinks } from "../../episodes/recordings";
import { getRoundStatus, RoundBadge } from "../round-status";
import { type VoteProject, VoteProjects } from "./vote-projects";

const ADMIN_GITHUB_ID = "7549148"; // TheOrcDev

async function getVoteCounts(roundId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ projectId: votes.projectId, total: count() })
    .from(votes)
    .where(eq(votes.roundId, roundId))
    .groupBy(votes.projectId);

  return new Map(rows.map((row) => [row.projectId, row.total]));
}

async function getRoundData(batch: number) {
  const [round] = await db
    .select()
    .from(votingRounds)
    .where(eq(votingRounds.batch, batch))
    .limit(1);

  if (!round) {
    return null;
  }

  const rows = await db
    .select({
      description: reviewedProjects.description,
      githubRepoUrl: reviewedProjects.githubRepoUrl,
      id: reviewedProjects.id,
      name: reviewedProjects.name,
    })
    .from(reviewedProjects)
    .where(eq(reviewedProjects.batch, batch));

  // Everything passed to the browser can be read there, so the counts stay on
  // the server until the winner is announced.
  const voteCounts = round.winnerId ? await getVoteCounts(round.id) : null;

  const projects: VoteProject[] = rows
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((project, look) => ({
      ...project,
      look,
      voteCount: voteCounts ? (voteCounts.get(project.id) ?? 0) : null,
    }));

  if (voteCounts) {
    // The winner goes first, also when another project has as many votes.
    projects.sort(
      (a, b) =>
        Number(b.id === round.winnerId) - Number(a.id === round.winnerId) ||
        (b.voteCount ?? 0) - (a.voteCount ?? 0)
    );
  }

  return { projects, round };
}

function statusText(round: SelectVotingRound, projects: VoteProject[]): string {
  const status = getRoundStatus(round);
  if (status === "open") {
    return "Voting is open!";
  }
  if (status === "upcoming") {
    return "Voting opens soon";
  }
  if (!round.winnerId) {
    return "Voting closed. Results coming soon!";
  }
  const total = projects.reduce((sum, p) => sum + (p.voteCount ?? 0), 0);
  return `Voting closed. ${total} ${total === 1 ? "vote" : "votes"} in total`;
}

/**
 * The episode's own link comes first, so a video that is added or corrected in
 * admin shows here too. The link saved with the round is for older rounds.
 */
async function getStreamLink({
  batch,
  livestreamUrl,
}: SelectVotingRound): Promise<{ text: string; url: string } | null> {
  const episodes = await getEpisodes().catch(() => []);
  // The links of a planned stream are a draft, not for visitors yet.
  const episode = episodes.find(
    ({ number, status }) => number === batch && status !== "planned"
  );
  const url = (episode && streamLinks(episode).at(0)?.url) ?? livestreamUrl;
  const text = episode?.status === "live" ? "Watch live" : "Watch the replay";
  return url ? { text, url } : null;
}

export async function VoteBatchContent({ batch: batchStr }: { batch: string }) {
  await connection();
  const batch = parseEpisodeNumber(batchStr);
  if (batch === null) {
    notFound();
  }

  const data = await getRoundData(batch);
  if (!data) {
    notFound();
  }

  const { projects, round } = data;
  const stream = await getStreamLink(round);

  // Check if current user already voted in this round + admin check
  let existingVoteProjectId: string | null = null;
  let isAdmin = false;
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user) {
    const [existingVote] = await db
      .select()
      .from(votes)
      .where(
        and(eq(votes.roundId, round.id), eq(votes.userId, session.user.id))
      )
      .limit(1);
    if (existingVote) {
      existingVoteProjectId = existingVote.projectId;
    }

    // Check if admin
    const [account] = await db
      .select()
      .from(accounts)
      .where(
        and(
          eq(accounts.userId, session.user.id),
          eq(accounts.providerId, "github")
        )
      )
      .limit(1);
    isAdmin = account?.accountId === ADMIN_GITHUB_ID;
  }

  return (
    <Page>
      <PageHeader title={round.title}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <RoundBadge status={getRoundStatus(round)}>
            {statusText(round, projects)}
          </RoundBadge>
          {stream ? <TextLink href={stream.url}>{stream.text}</TextLink> : null}
        </div>
      </PageHeader>

      <VoteProjects
        existingVoteProjectId={existingVoteProjectId}
        isAdmin={isAdmin}
        projects={projects}
        roundId={round.id}
        status={getRoundStatus(round)}
        winnerId={round.winnerId}
      />
    </Page>
  );
}
