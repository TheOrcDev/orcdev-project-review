import { Community } from "@/components/toy-drop/landing/community";
import { EpisodeShelf } from "@/components/toy-drop/landing/episode-shelf";
import { Hero } from "@/components/toy-drop/landing/hero";
import { LatestPicks } from "@/components/toy-drop/landing/latest-picks";
import { getEpisodes, getQueue } from "@/components/toy-drop/landing/queries";
import { pageMetadata } from "@/config/site-metadata";

const PACKS = 4;

export const metadata = pageMetadata({
  description:
    "Drop your open source project in the box. Every stream, the claw grabs projects at random and OrcDev reviews them live.",
  picture: {
    alt: "A red claw lifts a painted toy orc out of a box of plain ones",
    name: "landing",
  },
  title: "Open source, reviewed live",
});

export default async function LandingPage() {
  const [queue, { episodes, latestPicks, record }] = await Promise.all([
    getQueue(),
    getEpisodes(),
  ]);
  const picks = [...queue.picks, ...latestPicks].slice(0, PACKS);

  return (
    <main>
      <Hero waiting={queue.waiting} />
      <LatestPicks picks={picks} />
      <Community />
      <EpisodeShelf episodes={episodes} record={record} />
    </main>
  );
}
