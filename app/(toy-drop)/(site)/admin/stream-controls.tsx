import { getEpisodes, getNextEpisodeNumber } from "@/server/episode-queries";
import { StreamPanel } from "./stream-panel";

/** Dates, links and Go live for every episode. Render it for the admin only. */
export async function StreamControls() {
  const [stored, nextNumber] = await Promise.all([
    getEpisodes(),
    getNextEpisodeNumber(),
  ]);

  // One more than the next one, so the stream after it can be planned too.
  const newest = Math.max(nextNumber, stored.at(0)?.number ?? 0) + 1;
  const episodes = Array.from({ length: newest }, (_, index) => {
    const number = newest - index;
    return (
      stored.find((episode) => episode.number === number) ?? {
        number,
        startsAt: null,
        status: number < nextNumber ? ("ended" as const) : ("planned" as const),
        twitchUrl: null,
        xUrl: null,
        youtubeUrl: null,
      }
    );
  });

  return <StreamPanel episodes={episodes} nextNumber={nextNumber} />;
}
