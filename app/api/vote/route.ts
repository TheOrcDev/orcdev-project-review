import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { VOTING_ENABLED, VOTING_OFF_MESSAGE } from "@/config/voting";
import { db } from "@/db/drizzle";
import { reviewedProjects, votes, votingRounds } from "@/db/schema";
import { auth } from "@/lib/auth";
import { hasErrorCode, UNIQUE_VIOLATION } from "@/lib/db-errors";
import { checkGitHubAccount } from "@/lib/github-account";

export async function POST(request: Request) {
  if (!VOTING_ENABLED) {
    return NextResponse.json({ error: VOTING_OFF_MESSAGE }, { status: 403 });
  }

  try {
    // 1. Check auth
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const body = z
      .object({ projectId: z.uuid(), roundId: z.uuid() })
      .safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return NextResponse.json(
        { error: "roundId and projectId are required" },
        { status: 400 }
      );
    }
    const { projectId, roundId } = body.data;

    // 2. Check round is open
    const [round] = await db
      .select()
      .from(votingRounds)
      .where(eq(votingRounds.id, roundId))
      .limit(1);

    if (!round) {
      return NextResponse.json(
        { error: "Voting round not found" },
        { status: 404 }
      );
    }

    const now = new Date();
    if (now < round.opensAt) {
      return NextResponse.json(
        { error: "Voting hasn't opened yet" },
        { status: 400 }
      );
    }
    if (now > round.closesAt) {
      return NextResponse.json({ error: "Voting is closed" }, { status: 400 });
    }

    // 3. Check project belongs to this round's batch
    const [project] = await db
      .select()
      .from(reviewedProjects)
      .where(
        and(
          eq(reviewedProjects.id, projectId),
          eq(reviewedProjects.batch, round.batch)
        )
      )
      .limit(1);

    if (!project) {
      return NextResponse.json(
        { error: "Project not found in this round" },
        { status: 404 }
      );
    }

    // 4. Check the GitHub account: age and public repos
    const account = await checkGitHubAccount(session.user.id, "vote");
    if (!account.ok) {
      return NextResponse.json(
        { error: account.message },
        { status: account.status }
      );
    }

    // 5. Check no double vote (also enforced by DB unique constraint)
    const [existingVote] = await db
      .select()
      .from(votes)
      .where(and(eq(votes.roundId, roundId), eq(votes.userId, session.user.id)))
      .limit(1);

    if (existingVote) {
      return NextResponse.json(
        { error: "You already voted in this round" },
        { status: 409 }
      );
    }

    // 6. Cast vote
    await db.insert(votes).values({
      githubAccountAgeDays: account.ageDays,
      githubPublicRepos: account.publicRepos,
      githubUsername: account.username,
      projectId,
      roundId,
      userId: session.user.id,
    });

    return NextResponse.json({ success: true, votedFor: project.name });
  } catch (error) {
    // Two votes at the same moment: the database keeps the first one.
    if (hasErrorCode(error, UNIQUE_VIOLATION)) {
      return NextResponse.json(
        { error: "You already voted in this round" },
        { status: 409 }
      );
    }
    console.error("Vote error:", error);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
