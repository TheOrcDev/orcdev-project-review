import { Community } from "@/components/toy-drop/landing/community";
import { EpisodeShelf } from "@/components/toy-drop/landing/episode-shelf";
import { Hero } from "@/components/toy-drop/landing/hero";
import { LatestPicks } from "@/components/toy-drop/landing/latest-picks";
import { getEpisodes, getQueue } from "@/components/toy-drop/landing/queries";

const PACKS = 4;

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
