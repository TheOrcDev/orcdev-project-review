import { Community } from "@/components/toy-drop/landing/community";
import { EpisodeShelf } from "@/components/toy-drop/landing/episode-shelf";
import { Hero } from "@/components/toy-drop/landing/hero";
import { LatestPicks } from "@/components/toy-drop/landing/latest-picks";
import { LiveRefresh } from "@/components/toy-drop/landing/live-refresh";
import { signalOf } from "@/components/toy-drop/landing/live-signal";
import { getShelf, getStream } from "@/components/toy-drop/landing/queries";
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
  const [stream, shelf] = await Promise.all([getStream(), getShelf()]);
  const { state } = stream;
  // Archiving moves the picks of a stream to the shelf, also when it is live.
  const archived =
    state.phase === "before"
      ? undefined
      : shelf.episodes.find(({ number }) => number === state.episode.number);

  return (
    <main>
      <Hero
        latestPick={stream.picks.at(0)?.name}
        nextIsSoon={stream.nextIsSoon}
        pickCount={(archived?.projects ?? 0) + stream.pickCount}
        state={state}
        votingOpen={stream.votingOpen}
        waiting={stream.waiting}
      />
      <LatestPicks
        picks={[...stream.picks, ...shelf.latestPicks].slice(0, PACKS)}
      />
      <Community />
      <EpisodeShelf episodes={shelf.episodes} record={shelf.record} />
      {state.phase === "live" || stream.expectedAt ? (
        <LiveRefresh expectedAt={stream.expectedAt} shown={signalOf(stream)} />
      ) : null}
    </main>
  );
}
