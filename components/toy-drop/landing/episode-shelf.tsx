import Link from "next/link";
import { cn } from "@/lib/utils";
import { Section } from "../page";
import { TextLink } from "../text-link";

const SHELF_SIZE = 25;
const PHONE_SHELF_SIZE = 10;

const spineClass = [
  "bg-sky text-ink",
  "bg-studio text-ink",
  "bg-red text-white",
  "bg-leaf text-ink",
  "bg-ink text-white",
];

const spineHeight = ["h-40", "h-48", "h-44", "h-[9.5rem]", "h-[11.5rem]"];
const HEIGHT_STEP = 2;

export function EpisodeShelf({
  episodes,
  record,
}: {
  episodes: { number: number; projects: number }[];
  record: number;
}) {
  if (episodes.length === 0) {
    return null;
  }

  return (
    <Section aria-labelledby="episodes" className="pb-4 md:pb-6">
      <div className="mb-9 flex flex-wrap items-end justify-between gap-x-14 gap-y-4">
        <h2
          className="text-[clamp(2.125rem,4.3vw,4rem)] leading-none"
          id="episodes"
        >
          {episodes.length === 1
            ? "1 episode on the shelf"
            : `${episodes.length} episodes on the shelf`}
        </h2>
        <TextLink href="/reviewed-projects">Browse them all</TextLink>
      </div>
      <ul className="flex items-end gap-1 border-wood border-b-[18px] shadow-[0_14px_18px_-8px_#7a4a0088] md:gap-[5px]">
        {episodes.slice(0, SHELF_SIZE).map((episode, index) => (
          <li
            className={cn(
              "min-w-0 max-w-20 flex-1",
              index >= PHONE_SHELF_SIZE && "hidden md:block"
            )}
            key={episode.number}
          >
            <Link
              aria-label={`Episode ${episode.number}, ${episode.projects} ${
                episode.projects === 1 ? "project" : "projects"
              }`}
              className={cn(
                "grid place-items-end justify-center rounded-t-md pb-3 font-display text-lg leading-none shadow-[inset_5px_0_0_#ffffff30,inset_-5px_0_6px_#0002] motion-safe:transition-transform motion-safe:hover:-translate-y-2.5 md:text-xl",
                spineClass[episode.number % spineClass.length],
                spineHeight[(episode.number * HEIGHT_STEP) % spineHeight.length]
              )}
              href={`/reviewed-projects#episode-${episode.number}`}
              prefetch={false}
            >
              {episode.number}
            </Link>
          </li>
        ))}
      </ul>
      {record > 0 ? (
        <p className="mt-9 font-semibold">
          Biggest queue so far: {record} projects
        </p>
      ) : null}
    </Section>
  );
}
