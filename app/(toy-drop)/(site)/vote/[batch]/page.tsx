import { eq } from "drizzle-orm";
import { Suspense } from "react";
import { Page } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { pageMetadata } from "@/config/site-metadata";
import { db } from "@/db/drizzle";
import { votingRounds } from "@/db/schema";
import { metadata as notFoundMetadata } from "../../not-found";
import { VoteBatchContent } from "./vote-batch-content";

const EPISODE_NUMBER = /^[1-9]\d{0,3}$/;

/** Only asks whether the round exists, so no result can end up in a title. */
async function roundExists(batch: string): Promise<boolean> {
  if (!EPISODE_NUMBER.test(batch)) {
    return false;
  }
  const rounds = await db
    .select({ batch: votingRounds.batch })
    .from(votingRounds)
    .where(eq(votingRounds.batch, Number(batch)))
    .limit(1);

  return rounds.length > 0;
}

export async function generateStaticParams() {
  // Return a dummy param to satisfy cacheComponents validation
  // Real batches are resolved at request time
  return [{ batch: "0" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ batch: string }>;
}) {
  const { batch } = await params;

  if (!(await roundExists(batch))) {
    return notFoundMetadata;
  }

  return pageMetadata({
    description: `The projects OrcDev reviewed in episode ${batch}. See them all and vote for your favorite.`,
    picture: {
      alt: "Two boxed toy orcs, each with a vote button",
      name: "vote",
    },
    title: `Vote: episode ${batch}`,
  });
}

export default async function VotePage({
  params,
}: {
  params: Promise<{ batch: string }>;
}) {
  const { batch } = await params;

  return (
    <Suspense
      fallback={
        <Page>
          <Skeleton className="h-20 max-w-xl" />
          <Skeleton className="h-96" />
        </Page>
      }
    >
      <VoteBatchContent batch={batch} />
    </Suspense>
  );
}
