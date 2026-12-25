import "server-only";
import { desc } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db } from "@/db/drizzle";
import { votingRounds } from "@/db/schema";

export interface PublicRound {
  closesAt: string;
  episode: number;
  /** Only whether there is one. Who won and all votes stay on the vote page. */
  hasWinner: boolean;
  opensAt: string;
}

/** Every voting round, without votes. A new round can take a minute to show. */
export const getPublicRounds = unstable_cache(
  async (): Promise<PublicRound[]> => {
    const rows = await db
      .select({
        closesAt: votingRounds.closesAt,
        episode: votingRounds.batch,
        opensAt: votingRounds.opensAt,
        winnerId: votingRounds.winnerId,
      })
      .from(votingRounds)
      .orderBy(desc(votingRounds.batch));
    return rows.map(({ closesAt, episode, opensAt, winnerId }) => ({
      closesAt: closesAt.toISOString(),
      episode,
      hasWinner: winnerId !== null,
      opensAt: opensAt.toISOString(),
    }));
  },
  ["public-rounds"],
  { revalidate: 60 }
);
