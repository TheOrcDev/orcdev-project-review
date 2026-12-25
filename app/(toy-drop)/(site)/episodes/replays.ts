import { livestreams } from "@/config/livestreams";
import type { Episode } from "./episodes";

/** The old recording of an episode, unless it has a link of its own. */
export function withReplay(episode: Episode): Episode {
  if (episode.watch.length > 0) {
    return episode;
  }
  const replay = livestreams.find(
    (stream) => stream.episode === episode.number
  );
  return replay
    ? { ...episode, watch: [{ name: "YouTube", url: replay.url }] }
    : episode;
}
