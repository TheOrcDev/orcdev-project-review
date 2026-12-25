import { connection } from "next/server";
import { Badge } from "@/components/toy-drop/badge";
import { Button } from "@/components/toy-drop/button";
import { StreamStart } from "@/components/toy-drop/landing/next-stream";
import { Section } from "@/components/toy-drop/page";
import { TextLink } from "@/components/toy-drop/text-link";
import {
  type Episode,
  getStreamState,
  type StreamState,
} from "@/server/episode-queries";
import { streamLinks } from "./recordings";

const CHANNEL = "https://youtube.com/@orcdev";

/** The live stream or the next one. Shows nothing when there is neither. */
export async function StreamBand() {
  await connection();
  const state = await getStreamState().catch((error): StreamState => {
    console.error(error);
    return { next: null, phase: "before" };
  });

  if (state.phase === "live") {
    return <LiveBand episode={state.episode} />;
  }
  return state.next?.startsAt ? (
    <Section className={bandClass} tone="leaf">
      <p className="font-display text-2xl leading-tight">
        Next stream: episode {state.next.number}
      </p>
      <p className="font-bold first-letter:uppercase">
        <StreamStart
          isSoon={Date.parse(state.next.startsAt) <= Date.now()}
          startsAt={state.next.startsAt}
        />
      </p>
      {/* Like the front page: the other links stay private until it is live. */}
      <TextLink className={linkClass} href={state.next.youtubeUrl ?? CHANNEL}>
        {state.next.youtubeUrl ? "Remind me" : "Subscribe"} on YouTube
      </TextLink>
    </Section>
  ) : null;
}

const bandClass = "flex flex-wrap items-center gap-x-8 gap-y-3 py-6 md:py-7";
const linkClass = "inline-flex min-h-11 items-center";

function LiveBand({ episode }: { episode: Episode }) {
  const [main, ...others] = streamLinks(episode);

  return (
    <Section className={bandClass} tone="ink">
      <Badge tone="live">Live now</Badge>
      <p className="font-display text-2xl leading-tight">
        Episode {episode.number} is on
      </p>
      <Button asChild>
        <a
          href={main?.url ?? CHANNEL}
          rel="noopener noreferrer"
          target="_blank"
        >
          Watch live
        </a>
      </Button>
      {others.map(({ name, url }) => (
        <TextLink className={linkClass} href={url} key={name}>
          {name}
        </TextLink>
      ))}
    </Section>
  );
}
