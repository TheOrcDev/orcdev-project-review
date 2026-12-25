import { connection } from "next/server";
import { Suspense } from "react";
import { Badge } from "@/components/toy-drop/badge";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { LiveRefresh } from "@/components/toy-drop/landing/live-refresh";
import { signalOf } from "@/components/toy-drop/landing/live-signal";
import { NextStream } from "@/components/toy-drop/landing/next-stream";
import { getStream } from "@/components/toy-drop/landing/queries";
import { subheadingClass } from "@/components/toy-drop/page";
import { TextLink } from "@/components/toy-drop/text-link";
import { TWITCH_URL, YOUTUBE_URL } from "@/config/channels";
import type { Episode } from "@/server/episode-queries";
import { streamLinks } from "../episodes/recordings";

/** After submitting: when to watch, and where. Live, it leads to the stream. */
export function StreamInvite() {
  return (
    <Suspense fallback={<FollowCard />}>
      <CurrentInvite />
    </Suspense>
  );
}

async function CurrentInvite() {
  // Not part of the ready-made page: the form must never wait for the database.
  await connection();
  const stream = await getStream().catch((error) => {
    console.error(error);
    return null;
  });
  if (!stream) {
    return <FollowCard />;
  }

  const { state } = stream;
  return (
    <>
      {state.phase === "live" ? (
        <LiveCard episode={state.episode} />
      ) : (
        <FollowCard
          isSoon={stream.nextIsSoon}
          startsAt={state.next?.startsAt ?? null}
        />
      )}
      <LiveRefresh isLive={state.phase === "live"} shown={signalOf(stream)} />
    </>
  );
}

const cardClass = "flex w-full max-w-xl flex-col items-start gap-4";

function FollowCard({
  isSoon = false,
  startsAt = null,
}: {
  isSoon?: boolean;
  startsAt?: string | null;
}) {
  return (
    <Card className={cardClass}>
      <h2 className={subheadingClass}>Don’t miss the next livestream.</h2>
      {startsAt ? (
        <p className="font-bold">
          <NextStream isSoon={isSoon} startsAt={startsAt} />
        </p>
      ) : null}
      <Watch href={TWITCH_URL}>Follow OrcDev on Twitch</Watch>
    </Card>
  );
}

function LiveCard({ episode }: { episode: Episode }) {
  const [main, ...others] = streamLinks(episode);

  return (
    <Card className={cardClass}>
      <Badge tone="live">Live now, episode {episode.number}</Badge>
      <h2 className={subheadingClass}>OrcDev is live right now.</h2>
      <div className="flex flex-wrap items-center gap-x-7 gap-y-5">
        <Watch href={main?.url ?? YOUTUBE_URL}>Watch live</Watch>
        {others.map(({ name, url }) => (
          <TextLink href={url} key={name}>
            {name}
          </TextLink>
        ))}
      </div>
    </Card>
  );
}

function Watch({ children, href }: { children: string; href: string }) {
  return (
    <Button asChild className="max-sm:px-5 max-sm:text-xl" size="lg">
      <a href={href} rel="noopener noreferrer" target="_blank">
        {children}
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </Button>
  );
}
