import type { Metadata } from "next";
import { Suspense } from "react";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { TextLink } from "@/components/toy-drop/text-link";
import { pageMetadata } from "@/config/site-metadata";
import { JoinArea } from "./join-area";

export const metadata: Metadata = pageMetadata({
  description:
    "One pick every stream comes from makers who joined in. Type the word you hear on stream.",
  // The front page's picture, until this page has its own.
  picture: {
    alt: "A red claw lifts a painted toy orc out of a box of plain ones",
    name: "landing",
  },
  title: "The Horde pick",
});

const STEPS = [
  "Submit your project. That already puts it in every normal pick.",
  "Watch the stream. OrcDev says a secret word and opens it for a few minutes.",
  "Type the word here. One pick of the stream comes only from makers who did.",
];

export default function JoinPage() {
  return (
    <Page className="gap-8 lg:grid lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-16">
      <PageHeader
        intro="One pick every stream comes from makers who joined in."
        title="The Horde pick"
      />
      {/* Before the steps: the word is open for minutes only. */}
      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <Suspense fallback={<Skeleton className="h-80" />}>
          <JoinArea />
        </Suspense>
      </div>
      <section className="flex max-w-[44ch] flex-col gap-4">
        <h2 className="text-[1.75rem] leading-tight">How it works</h2>
        <ol className="flex list-decimal flex-col gap-3 pl-6 marker:font-display">
          {STEPS.map((step) => (
            <li className="pl-2" key={step}>
              {step}
            </li>
          ))}
        </ol>
        <p>
          Joining in is free. <TextLink href="/rules">Read the rules</TextLink>
        </p>
      </section>
    </Page>
  );
}
