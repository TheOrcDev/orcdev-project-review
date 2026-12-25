import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/toy-drop/button";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { TextLink } from "@/components/toy-drop/text-link";
import { pageMetadata } from "@/config/site-metadata";
import { isAdmin } from "@/lib/admin";
import { getPool } from "@/server/picks";
import { OrcMachine } from "./lazy-machine";

export const metadata = pageMetadata({
  description:
    "The claw machine that picks open source projects at random for OrcDev's live reviews.",
  picture: {
    alt: "The red claw hanging still above a heap of plain toy orcs",
    name: "orc-machine",
  },
  title: "The Orc Machine",
});

/** True during a stream too: visitors never see the machine itself here. */
function Sleeping() {
  return (
    <div className="grid items-center gap-x-14 gap-y-8 md:grid-cols-2">
      <PageHeader
        intro="There, the claw takes projects out of the box at random and OrcDev reviews them live."
        title="The Orc Machine only wakes up on stream."
      >
        <div className="mt-2 flex flex-wrap items-center gap-x-7 gap-y-5">
          <Button asChild size="lg">
            <Link href="/submit-project">Submit your project</Link>
          </Button>
          <TextLink href="https://join.thehorde.dev/">Join the Horde</TextLink>
        </div>
      </PageHeader>
      <div className="toy-window">
        <Image
          alt="The red claw hanging still above a heap of plain toy orcs"
          className="absolute bottom-[-4%] left-[-10%] w-[120%] max-w-none"
          height={1000}
          loading="eager"
          sizes="(max-width: 767px) 120vw, 60vw"
          src="/toy-drop/claw-asleep.webp"
          width={1600}
        />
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
