import { Suspense } from "react";
import { Page } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { VoteBatchContent } from "./vote-batch-content";

export async function generateStaticParams() {
  // Return a dummy param to satisfy cacheComponents validation
  // Real batches are resolved at request time
  return [{ batch: "0" }];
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
