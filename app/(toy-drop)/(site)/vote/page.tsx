import { Suspense } from "react";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { VotingRounds } from "./voting-rounds";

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
