import { Suspense } from "react";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { pageMetadata } from "@/config/site-metadata";
import { VotingRounds } from "./voting-rounds";

export const metadata = pageMetadata({
  description:
    "Vote for your favorite open source project from each episode. The winner gets a prize.",
  picture: { alt: "Two boxed toy orcs, each with a vote button", name: "vote" },
  title: "Vote",
});

export default function VoteIndexPage() {
  return (
    <Page>
      <PageHeader
        intro="Vote for your favorite project from each episode. Winner gets a prize!"
        title="Vote"
      />
      <Suspense fallback={<Skeleton className="h-72" />}>
        <VotingRounds />
      </Suspense>
    </Page>
  );
}
