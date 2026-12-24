import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TotalProjects } from "@/components/total-projects";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { Page, PageHeader } from "@/components/toy-drop/page";

export const metadata: Metadata = {
  robots: {
    follow: false,
    index: false,
  },
  title: "Project Stats",
};

export default function StatsPage() {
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
        <p className="font-display text-3xl">In the queue so far</p>
        <div className="toy-blister mt-6 grid min-h-72 place-items-center px-4 py-10 md:min-h-96">
          <p className="font-display text-[clamp(7rem,17vw,16rem)] leading-none">
            <Suspense fallback="0">
              <TotalProjects />
            </Suspense>
          </p>
        </div>
      </Card>
    </Page>
  );
}
