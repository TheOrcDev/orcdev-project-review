import type { Metadata } from "next";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { TextLink } from "@/components/toy-drop/text-link";
import { pageMetadata } from "@/config/site-metadata";

export const metadata: Metadata = pageMetadata({
  description: "How projects get picked on stream, in plain words.",
  // The front page's picture, until this page has its own.
  picture: {
    alt: "A red claw lifts a painted toy orc out of a box of plain ones",
    name: "landing",
  },
  title: "The rules",
});

/**
 * NOT READY TO GO LIVE. Three things are open:
 * 1. The name of who runs this.
 * 2. A contact address.
 * 3. A local legal check of these rules and of the draw: prize-draw law,
 *    countries and ages, how long entries are kept, and what Twitch and X ask.
 */
const RUN_BY = "[name]";
const CONTACT = "[contact address]";

const headingClass = "text-[1.75rem] leading-tight";
const listClass = "flex list-disc flex-col gap-2 pl-6";

export default function RulesPage() {
  return (
    <Page className="gap-10" width="narrow">
      <PageHeader
        intro="How projects get picked on stream, in plain words."
        title="The rules"
      />

      <section className="flex flex-col gap-3">
        <h2 className={headingClass}>Getting in the box</h2>
        <ul className={listClass}>
          <li>Submitting a project is free. You never have to buy anything.</li>
          <li>You don’t need to sign in to submit.</li>
          <li>
            A star, a follow or joining our Discord is always welcome, but it
            never changes your chances.
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={headingClass}>The main picks</h2>
        <ul className={listClass}>
          <li>Every project in the queue has the same chance.</li>
          <li>
            Our server draws at random. The claw only shows what was drawn.
          </li>
          <li>
            OrcDev can put a project back, for example after a wrong press, or
            take out one that is broken or breaks the rules.
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={headingClass}>The Horde pick</h2>
        <ul className={listClass}>
          <li>
            At most one pick per stream comes only from makers who joined in.
          </li>
          <li>
            To join in, type the word OrcDev says on stream on the{" "}
            <TextLink href="/join">Horde pick page</TextLink> before the time
            runs out.
          </li>
          <li>
            You need a project in the queue and a GitHub account that is 90+
            days old with 3+ public repos.
          </li>
          <li>
            One entry per person and per project. Everyone who joined in has the
            same chance, and the card shows how many were in the draw.
          </li>
          <li>Joining in counts for one stream. The next one starts fresh.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={headingClass}>What we keep</h2>
        <p>
          Signing in with GitHub saves your account on this site, as it does for
          voting. When you join in, we also store which project you entered.
          After the stream, when the queue is archived, that entry is no longer
          linked to your account.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={headingClass}>Who runs this</h2>
        <p>
          The Orc Machine is run by {RUN_BY}. Questions, or want your entry
          removed? Contact: {CONTACT}.
        </p>
      </section>

      <p>
        GitHub, Discord, YouTube, Twitch and X don’t run or sponsor any of this.
      </p>
    </Page>
  );
}
