import { and, count, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { VOTING_ENABLED, VOTING_OFF_MESSAGE } from "@/config/voting";
import { db } from "@/db/drizzle";
import { accounts, votes, votingRounds } from "@/db/schema";
import { auth } from "@/lib/auth";

const ADMIN_GITHUB_ID = "7549148"; // TheOrcDev
const announceBody = z.object({
  projectId: z.uuid().optional(),
  roundId: z.uuid(),
});

export async function POST(req: Request) {
  if (!VOTING_ENABLED) {
    return NextResponse.json({ error: VOTING_OFF_MESSAGE }, { status: 403 });
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Check if user is admin via GitHub account ID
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

  if (!account || account.accountId !== ADMIN_GITHUB_ID) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const body = announceBody.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "roundId is required" }, { status: 400 });
  }
  const { projectId, roundId } = body.data;

  // Get the round
  const [round] = await db
    .select()
    .from(votingRounds)
    .where(eq(votingRounds.id, roundId))
    .limit(1);

  if (!round) {
    return NextResponse.json({ error: "Round not found" }, { status: 404 });
  }

  if (round.winnerId) {
    return NextResponse.json(
      { error: "Winner already announced", winnerId: round.winnerId },
      { status: 400 }
    );
  }

  if (new Date() <= round.closesAt) {
    return NextResponse.json(
      { error: "Voting has not closed yet" },
      { status: 400 }
    );
  }

  const counts = await db
    .select({ projectId: votes.projectId, total: count() })
    .from(votes)
    .where(eq(votes.roundId, roundId))
    .groupBy(votes.projectId);
  const maxVotes = Math.max(0, ...counts.map(({ total }) => total));
  const leaders = counts
    .filter(({ total }) => total === maxVotes)
    .map((row) => row.projectId);

  if (leaders.length === 0) {
    return NextResponse.json({ error: "No votes cast" }, { status: 400 });
  }

  const winnerId = leaders.length === 1 ? leaders[0] : projectId;
  if (!(winnerId && leaders.includes(winnerId))) {
    return NextResponse.json(
      { error: "It is a tie. Choose the winner.", tied: leaders },
      { status: 409 }
    );
  }

  // Once announced, a winner never changes, also not with two presses at once.
  const announced = await db
    .update(votingRounds)
    .set({ winnerId })
    .where(and(eq(votingRounds.id, roundId), isNull(votingRounds.winnerId)))
    .returning({ id: votingRounds.id });

  if (announced.length === 0) {
    return NextResponse.json(
      { error: "Winner already announced" },
      { status: 400 }
    );
  }

  return NextResponse.json({ votes: maxVotes, winnerId });
}
