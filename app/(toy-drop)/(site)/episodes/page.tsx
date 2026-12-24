import { Play } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { Notice } from "@/components/toy-drop/notice";
import { PageHeader, Section } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { TextLink } from "@/components/toy-drop/text-link";
import { livestreams } from "@/config/livestreams";
import { pageMetadata } from "@/config/site-metadata";
import { getReviewedProjects } from "@/server/projects";
import { EpisodeList } from "./episode-list";
import { EpisodeSearch } from "./episode-search";
import { groupByEpisode } from "./episodes";

export const metadata = pageMetadata({
  description:
    "Every open source project OrcDev reviewed, episode by episode, with search and all livestream recordings.",
  picture: {
    alt: "Three toy orcs on a shelf full of episodes",
    name: "episodes",
  },
  title: "Episodes",
});

export default function EpisodesPage() {
  return (
    <main>
      <Section className="flex flex-col gap-6 pt-8 pb-8 md:pt-12 md:pb-14">
        <PageHeader
          intro="Find a project OrcDev reviewed, or watch an old stream."
          title="Every episode, on one shelf."
        >
          <TextLink href="#livestreams">Go to the livestreams</TextLink>
        </PageHeader>
        <div className="max-w-xl">
          <Suspense fallback={<Skeleton className="h-14" />}>
            <EpisodeSearch />
          </Suspense>
        </div>
      </Section>

      <Section
        aria-labelledby="reviewed-projects"
        className="pt-8 md:pt-16"
        tone="white"
      >
        <h2 className={headingClass} id="reviewed-projects">
          Reviewed projects
        </h2>
        <Suspense fallback={<EpisodesLoading />}>
          <Episodes />
        </Suspense>
      </Section>

      <Section aria-labelledby="livestreams" tone="sky">
        <h2 className={`${headingClass} scroll-mt-6`} id="livestreams">
          Livestreams
        </h2>
        <p className="mt-3 text-xl">Every recording, newest first.</p>
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
          {livestreams.map(({ date, url }) => (
            <li key={url}>
              <TextLink
                className="flex h-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3.5 no-underline shadow-toy hover:underline"
                href={url}
              >
                <span className="font-display font-normal text-[1.1875rem] leading-tight">
                  {date.slice(0, -5)}
                </span>{" "}
                <span className="flex items-center gap-2 text-base">
                  <Play aria-hidden className="size-4 fill-red text-red" />
                  {date.slice(-4)}
                </span>
              </TextLink>
            </li>
          ))}
        </ul>
      </Section>
    </main>
  );
}

const headingClass = "text-[clamp(2.125rem,4.3vw,3.5rem)] leading-none";

async function Episodes() {
  const episodes = await loadEpisodes();
  if (episodes) {
    return <EpisodeList episodes={episodes} />;
  }

  return (
    <Notice
      className="mt-8 max-w-xl"
      title="The reviewed projects did not load."
      tone="error"
    >
      <p>
        <TextLink href="/episodes">Try again</TextLink> in a moment. The
        livestreams below still work.
      </p>
    </Notice>
  );
}

/** The recordings need no database, so a failure here must not hide them. */
async function loadEpisodes() {
  // Never during the build, so a cut-off query there is not caught as a failure.
  await connection();
  try {
    return groupByEpisode(await getReviewedProjects());
  } catch (error) {
    console.error(error);
    return null;
  }
}

function EpisodesLoading() {
  return (
    <div className="mt-16 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      <p className="sr-only">Loading the episodes</p>
      {["a", "b", "c", "d", "e", "f"].map((key) => (
        <Skeleton className="h-[28rem]" key={key} />
      ))}
    </div>
  );
}
