import Link from "next/link";
import { Button } from "@/components/toy-drop/button";
import { PackCard } from "@/components/toy-drop/card";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { pageMetadata } from "@/config/site-metadata";

export const metadata = pageMetadata({
  description:
    "The page you are looking for does not exist. Please check the URL and try again.",
  picture: { alt: "A lost toy orc in its box", name: "404" },
  title: "Page not found",
});

export default function NotFound() {
  return (
    <Page className="gap-12 md:flex-row md:items-center md:justify-between">
      <PageHeader
        intro="You are lost. The page you are looking for does not exist."
        title="Uh-oh! Nothing in this box."
      >
        <Button asChild className="mt-4" size="lg">
          <Link href="/">Go to the front page</Link>
        </Button>
      </PageHeader>
      <PackCard
        className="w-full max-w-80 shrink-0 md:rotate-3"
        description="Fell off the shelf. Not for sale."
        headingLevel="h2"
        label="No. 404"
        orc={1}
        title="lost-orc"
        tone="sky"
      />
    </Page>
  );
}
