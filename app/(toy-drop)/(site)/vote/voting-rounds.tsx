import { desc } from "drizzle-orm";
import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { Notice } from "@/components/toy-drop/notice";
import { OrcPicture } from "@/components/toy-drop/orc-picture";
import {
  sectionHeadingClass,
  subheadingClass,
} from "@/components/toy-drop/page";
import { toneClass } from "@/components/toy-drop/tones";
import { db } from "@/db/drizzle";
import { type SelectVotingRound, votingRounds } from "@/db/schema";
import { cn } from "@/lib/utils";
import { cardTone } from "./card-tone";
import { getRoundStatus, RoundBadge } from "./round-status";

/** Most titles already say "Episode 26". A date with a 26 in it does not count. */
function namesEpisode({ batch, title }: SelectVotingRound): boolean {
  return new RegExp(`episode\\s*#?${batch}\\b`, "i").test(title);
}

/** The round people can vote in now gets the big box. */
function OpenRound({ round }: { round: SelectVotingRound }) {
  return (
    <Card
      className="flex items-center justify-between gap-6 md:px-12"
      tone="sky"
    >
      <div className="flex min-w-0 flex-col items-start gap-4">
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <RoundBadge status="open" />
          {namesEpisode(round) ? null : <span>Episode {round.batch}</span>}
        </div>
        <h2 className={sectionHeadingClass}>{round.title}</h2>
        <Button asChild className="mt-2" size="lg">
          <Link
            aria-label={`Vote now: ${round.title}`}
            href={`/vote/${round.batch}`}
          >
            Vote now
          </Link>
        </Button>
      </div>
      <div className="toy-blister hidden w-56 shrink-0 sm:block lg:w-64">
        <OrcPicture orc={round.batch} />
      </div>
    </Card>
  );
}

/** An older or upcoming round: a numbered box on the shelf. */
function RoundRow({ round }: { round: SelectVotingRound }) {
  return (
    <Card className="relative flex h-full items-stretch gap-5 p-0 sm:p-0">
      <span
        className={cn(
          "flex w-20 shrink-0 items-center justify-center rounded-l-[1.25rem] font-display text-3xl",
          toneClass[cardTone(round.batch)]
        )}
      >
        <span className="sr-only">Episode </span>
        {round.batch}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-2 py-5 pr-5">
        <h3 className="text-2xl leading-tight [overflow-wrap:anywhere]">
          <Link
            className="decoration-2 underline-offset-4 after:absolute after:inset-0 hover:underline"
            href={`/vote/${round.batch}`}
          >
            {round.title}
          </Link>
        </h3>
        <RoundBadge status={getRoundStatus(round)} />
      </div>
    </Card>
  );
}

export async function VotingRounds() {
  await connection();
  const rounds = await db
    .select()
    .from(votingRounds)
    .orderBy(desc(votingRounds.batch))
    .limit(20);

  if (rounds.length === 0) {
    return (
      <Notice className="max-w-2xl" title="No voting rounds yet.">
        Check back after the next stream!
      </Notice>
    );
  }

  const open = rounds.filter((round) => getRoundStatus(round) === "open");
  const others = rounds.filter((round) => getRoundStatus(round) !== "open");

  return (
    <>
      {open.map((round) => (
        <OpenRound key={round.id} round={round} />
      ))}

      {others.length > 0 ? (
        <section className="flex flex-col gap-5">
          <h2 className={subheadingClass}>
            {open.length > 0 ? "Other rounds" : "All rounds"}
          </h2>
          <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {others.map((round) => (
              <li className="min-w-0" key={round.id}>
                <RoundRow round={round} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
