import type { Metadata } from "next";
import { Suspense } from "react";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { TextLink } from "@/components/toy-drop/text-link";
import { JoinArea } from "./join-area";

export const metadata: Metadata = {
  description:
    "One pick every stream comes from makers who joined in. Type the word you hear on stream.",
  title: "The Horde pick | OrcDev Project Review",
};

const STEPS = [
  "Submit your project. That already puts it in every normal pick.",
  "Watch the stream. OrcDev says a secret word and opens it for a few minutes.",
  "Type the word here. One pick of the stream comes only from makers who did.",
];

export default function JoinPage() {
  return (
    <Page className="gap-10 lg:grid lg:grid-cols-2 lg:items-start lg:gap-16">
      <div className="flex min-w-0 flex-col items-start gap-8">
        <PageHeader
          intro="One pick every stream comes from makers who joined in."
          title="The Horde pick"
        />
        <ol className="flex max-w-[44ch] list-decimal flex-col gap-3 pl-6 marker:font-display">
          {STEPS.map((step) => (
            <li className="pl-2" key={step}>
              {step}
            </li>
          ))}
        </ol>
        <p>
          Joining in is free. <TextLink href="/rules">Read the rules</TextLink>
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <JoinArea />
      </Suspense>
    </Page>
  );
}
