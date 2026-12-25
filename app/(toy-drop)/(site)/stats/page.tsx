import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { LiveRefresh } from "@/components/toy-drop/landing/live-refresh";
import { signalOf } from "@/components/toy-drop/landing/live-signal";
import { getStream } from "@/components/toy-drop/landing/queries";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { pageMetadata } from "@/config/site-metadata";

export const metadata: Metadata = {
  ...pageMetadata({
    description:
      "How many open source projects are waiting for a live review by OrcDev.",
    picture: {
      alt: "A question mark above a box full of toy orcs",
      name: "stats",
    },
    title: "Project stats",
  }),
  robots: {
    follow: false,
    index: false,
  },
};

export default async function StatsPage() {
  // The same copy as the front page, so both always show the same number.
  const stream = await getStream();

  return (
    <Page className="gap-10 lg:grid lg:grid-cols-2 lg:items-center lg:gap-16">
      <PageHeader
        intro="Projects submitted for live review"
        title="OrcDev Project Review"
      >
        <p className="max-w-[44ch]">
          Got an open source project? Submit yours and join the queue for a live
          code review on stream.
        </p>
        <Button asChild className="mt-2" size="lg">
          <Link href="/submit-project">Submit your project</Link>
        </Button>
        <p className="mt-2 font-bold">review.thehorde.dev</p>
      </PageHeader>

      <Card className="text-center" tone="sky">
        <p className="font-display text-3xl">In the queue</p>
        <div className="toy-blister mt-6 grid min-h-72 place-items-center px-4 py-10 md:min-h-96">
          <p className="font-display text-[clamp(7rem,17vw,16rem)] leading-none">
            {stream.waiting}
          </p>
        </div>
      </Card>
      <LiveRefresh
        isLive={stream.state.phase === "live"}
        shown={signalOf(stream)}
      />
    </Page>
  );
}
