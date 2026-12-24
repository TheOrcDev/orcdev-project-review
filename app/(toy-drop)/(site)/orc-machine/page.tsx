import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/toy-drop/button";
import { OrcPicture } from "@/components/toy-drop/orc-picture";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { isAdmin } from "@/lib/admin";
import { getPool } from "@/server/picks";
import { OrcMachine } from "./orc-machine";

export const metadata: Metadata = { title: "The Orc Machine" };

function Sleeping() {
  return (
    <div className="grid items-center gap-8 md:grid-cols-[1fr_20rem]">
      <PageHeader
        intro="It wakes up on stream. Then the claw takes one project out of the box, and that one gets reviewed."
        title="The Orc Machine is sleeping"
      >
        <p className="max-w-[44ch]">
          OrcDev also picks one project from the Discord community each stream,
          so joining gives you an extra chance.
        </p>
        <div className="mt-2 flex flex-wrap gap-4">
          <Button asChild>
            <Link href="/submit-project">Submit a project</Link>
          </Button>
          <Button asChild variant="secondary">
            <a
              href="https://join.thehorde.dev/"
              rel="noopener noreferrer"
              target="_blank"
            >
              Join the Discord
            </a>
          </Button>
        </div>
      </PageHeader>
      <div className="toy-blister max-md:hidden">
        <OrcPicture loading="eager" orc={1} />
      </div>
    </div>
  );
}

async function Machine() {
  if (!(await isAdmin())) {
    return <Sleeping />;
  }

  return <OrcMachine firstPool={await getPool()} />;
}

export default function OrcMachinePage() {
  return (
    <Page>
      <Suspense fallback={<Skeleton className="h-[60dvh]" />}>
        <Machine />
      </Suspense>
    </Page>
  );
}
