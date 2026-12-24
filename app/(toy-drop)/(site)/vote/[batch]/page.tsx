import { Suspense } from "react";
import { Page } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { pageMetadata } from "@/config/site-metadata";
import { metadata as allRoundsMetadata } from "../page";
import { VoteBatchContent } from "./vote-batch-content";

const EPISODE_NUMBER = /^\d{1,4}$/;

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

  // Anyone can type an address, and its words should not end up in a title.
  if (!EPISODE_NUMBER.test(batch)) {
    return allRoundsMetadata;
  }

  return pageMetadata({
    description: `The projects OrcDev reviewed in episode ${batch}. Star your favorite on GitHub and vote for it.`,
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
