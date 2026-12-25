import { ArrowUpRight, Play, Trophy, Vote } from "lucide-react";
import { OrcPicture } from "@/components/toy-drop/orc-picture";
import { TextLink } from "@/components/toy-drop/text-link";
import { packTone, toneClass } from "@/components/toy-drop/tones";
import { cn } from "@/lib/utils";
import { countOf, type Episode } from "./episodes";

/** One episode as a toy box: printed card, hang hole, its projects inside. */
export function EpisodeCard({
  number,
  projects,
  searching,
  vote,
  watch,
}: Episode & { searching: boolean }) {
  return (
    <article
      className={cn(
        "relative flex min-w-0 scroll-mt-4 flex-col rounded-[1.25rem] px-3 pt-9 pb-3 shadow-toy",
        toneClass[packTone(number)]
      )}
    >
      <span
        aria-hidden
        className="absolute top-4 left-1/2 h-3.5 w-16 -translate-x-1/2 rounded-lg bg-white shadow-[inset_0_2px_3px_#0004]"
      />
      <div className="flex items-end justify-between gap-3 pl-2">
        <div className="pb-4">
          <h3
            className="text-[1.75rem] leading-tight"
            id={`episode-${number}`}
            tabIndex={-1}
          >
            Episode {number}
          </h3>
          <p className="text-base">
            {searching
              ? `${projects.length} found`
              : countOf(projects.length, "project")}
          </p>
        </div>
        <OrcPicture className="w-20 shrink-0" orc={number} />
      </div>
      <ul className="divide-y-2 divide-studio overflow-hidden rounded-xl bg-white">
        {projects.map(({ id, name, repo, url }) => (
          <li key={id}>
            <TextLink
              className="group flex min-h-14 items-center justify-between gap-3 px-4 py-2.5 no-underline -outline-offset-4 hover:bg-studio"
              href={url}
            >
              <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                <span className="block decoration-2 underline-offset-4 group-hover:underline">
                  {name}
                </span>
                <span className="block font-medium text-[0.9375rem]">
                  {repo}
                </span>
              </span>
              <ArrowUpRight aria-hidden className="size-5 shrink-0" />
            </TextLink>
          </li>
        ))}
      </ul>
      {watch.length > 0 || vote ? (
        <ul className="flex flex-wrap gap-x-5 pt-3 pl-2">
          {watch.map((place) => (
            <li key={place.name}>
              <TextLink
                aria-label={`Watch episode ${number} on ${place.name}`}
                className="inline-flex min-h-11 items-center gap-2"
                href={place.url}
              >
                <Play aria-hidden className="size-4 fill-ink" />
                {place.name}
              </TextLink>
            </li>
          ))}
          {vote ? (
            <li>
              <VoteLink number={number} vote={vote} />
            </li>
          ) : null}
        </ul>
      ) : null}
    </article>
  );
}

function VoteLink({
  number,
  vote,
}: {
  number: number;
  vote: NonNullable<Episode["vote"]>;
}) {
  const Icon = vote === "open" ? Vote : Trophy;
  const text = vote === "open" ? "Vote for a pick" : "See the winner";

  return (
    <TextLink
      aria-label={`${text}, episode ${number}`}
      className="inline-flex min-h-11 items-center gap-2"
      href={`/vote/${number}`}
      // One per box, and most visitors are signed out and would be redirected.
      prefetch={false}
    >
      <Icon aria-hidden className="size-4" />
      {text}
    </TextLink>
  );
}
