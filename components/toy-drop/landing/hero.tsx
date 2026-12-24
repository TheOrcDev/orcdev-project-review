import Link from "next/link";
import { Badge } from "../badge";
import { Button } from "../button";
import { prefetchFor } from "../old-pages";
import { TextLink } from "../text-link";
import { ClawWindow } from "./claw-window";

export function Hero({ waiting }: { waiting: number }) {
  return (
    <section className="mx-auto grid overflow-x-clip w-full max-w-[90rem] items-center gap-5 px-5 pt-6 pb-11 md:grid-cols-[minmax(0,41fr)_minmax(0,59fr)] md:gap-9 md:px-12 md:pt-8 md:pb-16">
      <div>
        <Badge>Next stream: follow for the date</Badge>
        <h1 className="mt-4 text-[clamp(2.75rem,13.6vw,3.75rem)] leading-[.94] tracking-[-.01em] md:mt-5 md:text-[clamp(2.875rem,6.1vw,6.25rem)]">
          Drop your project in the box.
        </h1>
        <p className="mt-4 max-w-[31ch] md:mt-6 md:text-xl">
          Every stream, the claw grabs projects at random and OrcDev reviews
          them live. No sign-in needed.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-5 md:mt-8">
          <Button
            asChild
            className="md:max-lg:px-5 md:max-lg:text-xl"
            size="lg"
          >
            <Link
              href="/submit-project"
              prefetch={prefetchFor("/submit-project")}
            >
              Submit your project
            </Link>
          </Button>
          <TextLink href="https://youtube.com/@orcdev">
            Follow on YouTube
          </TextLink>
        </div>
        <p className="mt-9 hidden max-w-[36ch] text-sm md:block">
          Contents: open source. Small parts included, node_modules not
          included.
        </p>
      </div>
      <ClawWindow waiting={waiting} />
    </section>
  );
}
