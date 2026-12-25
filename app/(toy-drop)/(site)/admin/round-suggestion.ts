"use server";

import { max } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { votingRounds } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import { getEpisodes, getNextEpisodeNumber } from "@/server/episode-queries";

export interface RoundSuggestion {
  batch: string;
  livestreamUrl: string;
  title: string;
}

/** The last episode, while it has no voting round yet. For the admin only. */
export async function getRoundSuggestion(): Promise<
  RoundSuggestion | undefined
> {
  if (!(await isAdmin())) {
    return;
  }

  const [next, [newest]] = await Promise.all([
    getNextEpisodeNumber(),
    db.select({ batch: max(votingRounds.batch) }).from(votingRounds),
  ]);
  const last = next - 1;
  if (last < 1 || (newest?.batch ?? 0) >= last) {
    return;
  }
  const episode = (await getEpisodes()).find((item) => item.number === last);

  return {
    batch: String(last),
    livestreamUrl:
      episode?.youtubeUrl ?? episode?.twitchUrl ?? episode?.xUrl ?? "",
    title: `Episode ${last}`,
  };
}
