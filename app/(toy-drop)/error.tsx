"use client";

import Link from "next/link";
import { Button } from "@/components/toy-drop/button";
import { Page, PageHeader } from "@/components/toy-drop/page";

export default function ToyDropError({ reset }: { reset: () => void }) {
  return (
    <Page>
      <PageHeader
        intro="Something went wrong on our side. Try again, or go back to the front page."
        title="That one slipped out of the claw."
      />
      <div className="flex flex-wrap gap-4">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="secondary">
          <Link href="/">Go to the front page</Link>
        </Button>
      </div>
    </Page>
  );
}
