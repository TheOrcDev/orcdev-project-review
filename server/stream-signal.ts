import "server-only";
import { gt, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getStream } from "@/components/toy-drop/landing/queries";
import {
  pageSignal,
  type StreamSignal,
} from "@/components/toy-drop/stream-signal";
import { db } from "@/db/drizzle";
import { hordeWords } from "@/db/schema";
import { EPISODES_TAG } from "@/server/episode-queries";
import { isMissingTable } from "@/server/pick-queries";

async function isWordOpen(): Promise<boolean> {
  try {
    const open = await db
      .select({ id: hordeWords.id })
      .from(hordeWords)
      .where(gt(hordeWords.closesAt, sql`now()`));
    return open.length > 0;
  } catch (error) {
    // Pages must keep working until the table is created.
    if (isMissingTable(error)) {
      return false;
    }
    throw error;
  }
}

/** Everything open pages wait for. Public, and read once for everybody. */
export async function getStreamSignal(): Promise<StreamSignal> {
  "use cache";
  cacheTag("projects", EPISODES_TAG);
  cacheLife({ expire: 60, revalidate: 5, stale: 0 });

  const [stream, wordOpen] = await Promise.all([getStream(), isWordOpen()]);
  return { isWordOpen: wordOpen, page: pageSignal(stream) };
}
