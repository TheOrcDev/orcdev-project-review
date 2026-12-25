import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Episode, StreamState } from "@/server/episode-queries";
import { Badge } from "../badge";
import { Button } from "../button";
import { prefetchFor } from "../old-pages";
import { TextLink } from "../text-link";
import { ClawWindow } from "./claw-window";
import { countWord } from "./count-word";
import { NextStream } from "./next-stream";

const CHANNEL_URL = "https://youtube.com/@orcdev";
const TWITCH_URL = "https://www.twitch.tv/orcdev";
const NEARLY_EMPTY = 5;

export interface HeroProps {
  latestPick?: string;
  /** The next stream starts within minutes, see getStream(). */
  nextIsSoon: boolean;
  /** Public picks of the running stream, or of the one that just ended. */
  pickCount: number;
  state: StreamState;
  votingOpen: boolean;
  waiting: number;
}

function MainAction({ children, href }: { children: string; href: string }) {
  const isExternal = href.startsWith("http");

  return (
    <Button asChild className="md:max-lg:px-5 md:max-lg:text-xl" size="lg">
      <Link
        href={href}
        prefetch={prefetchFor(href)}
        {...(isExternal
          ? { rel: "noopener noreferrer", target: "_blank" }
          : {})}
      >
        {children}
      </Link>
    </Button>
  );
}

function Pitch({
  actions,
  badge,
  children,
  finePrint,
  finePrintOnPhone = false,
  title,
}: {
  actions: ReactNode;
  badge: ReactNode;
  children: ReactNode;
  finePrint: ReactNode;
  finePrintOnPhone?: boolean;
  title: string;
}) {
  return (
    <div>
      {badge}
      <h1 className="mt-4 text-[clamp(2.75rem,13.6vw,3.75rem)] leading-[.94] tracking-[-.01em] md:mt-5 md:text-[clamp(2.875rem,6.1vw,6.25rem)]">
        {title}
      </h1>
      <p
        aria-live="polite"
        className="mt-4 max-w-[31ch] [overflow-wrap:anywhere] md:mt-6 md:text-xl"
      >
        {children}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-5 md:mt-8">
        {actions}
      </div>
      <p
        className={cn(
          "max-w-[36ch] md:mt-9 md:text-base",
          finePrintOnPhone ? "mt-6 font-semibold text-base" : "hidden md:block"
        )}
      >
        {finePrint}
      </p>
    </div>
  );
}

const CONTENTS =
  "Contents: open source. Small parts included, node_modules not included.";

/** Leads to where the streams are. Larger to tap than it looks. */
function NextStreamBadge(props: ComponentProps<typeof NextStream>) {
  return (
    <a
      className="group relative inline-flex rounded-lg after:absolute after:-inset-1.5"
      href={TWITCH_URL}
      rel="noopener noreferrer"
      target="_blank"
    >
      <Badge className="decoration-2 underline-offset-4 group-hover:underline">
        <NextStream {...props} />
      </Badge>
      <span className="sr-only">(watch on Twitch, opens in a new tab)</span>
    </a>
  );
}

function Before({
  next,
  nextIsSoon,
}: Pick<HeroProps, "nextIsSoon"> & { next: Episode | null }) {
  return (
    <Pitch
      actions={
        <>
          <MainAction href="/submit-project">Submit your project</MainAction>
          {next?.youtubeUrl ? (
            <TextLink href={next.youtubeUrl}>Remind me on YouTube</TextLink>
          ) : (
            <TextLink href={CHANNEL_URL}>Subscribe on YouTube</TextLink>
          )}
        </>
      }
      badge={
        <NextStreamBadge
          isSoon={nextIsSoon}
          startsAt={next?.startsAt ?? null}
        />
      }
      finePrint={CONTENTS}
      title="Drop your project in the box."
    >
      Every stream, the claw grabs projects at random and OrcDev reviews them
      live. No sign-in needed.
    </Pitch>
  );
}

function Live({
  episode,
  latestPick,
  pickCount,
}: Pick<HeroProps, "latestPick" | "pickCount"> & { episode: Episode }) {
  const places = [
    { href: episode.youtubeUrl, label: "YouTube" },
    { href: episode.twitchUrl, label: "Twitch" },
    { href: episode.xUrl, label: "X" },
  ].filter((place): place is { href: string; label: string } =>
    Boolean(place.href)
  );
  const [main = { href: CHANNEL_URL, label: "YouTube" }, ...others] = places;

  return (
    <Pitch
      actions={
        <>
          <MainAction href={main.href}>Watch live</MainAction>
          {others.map((place) => (
            <TextLink href={place.href} key={place.label}>
              {place.label}
            </TextLink>
          ))}
        </>
      }
      badge={<Badge tone="live">Live now, episode {episode.number}</Badge>}
      finePrint={CONTENTS}
      title="The claw is awake."
    >
      {latestPick ? (
        <>
          Latest pick: <b>{latestPick}</b>.{" "}
        </>
      ) : null}
      {pickCount > 0
        ? `${countWord(pickCount)} ${pickCount === 1 ? "pick" : "picks"} so far.`
        : "OrcDev is live and the first pick is on its way."}
    </Pitch>
  );
}

function After({
  episode,
  next,
  nextIsSoon,
  pickCount,
  votingOpen,
  waiting,
}: Pick<HeroProps, "nextIsSoon" | "pickCount" | "votingOpen" | "waiting"> & {
  episode: Episode;
  next: Episode | null;
}) {
  const replayUrl = episode.youtubeUrl ?? episode.twitchUrl ?? episode.xUrl;

  return (
    <Pitch
      actions={
        <>
          <MainAction href={replayUrl ?? CHANNEL_URL}>
            {replayUrl ? "Watch the replay" : "Watch on YouTube"}
          </MainAction>
          {votingOpen ? (
            <TextLink href={`/vote/${episode.number}`}>
              Vote for a pick
            </TextLink>
          ) : (
            <TextLink href="/submit-project">Submit your project</TextLink>
          )}
        </>
      }
      badge={
        next ? (
          <NextStreamBadge isSoon={nextIsSoon} startsAt={next.startsAt} />
        ) : (
          <Badge>Episode {episode.number} has ended</Badge>
        )
      }
      finePrint={
        next ? CONTENTS : <NextStream isSoon={false} startsAt={null} />
      }
      finePrintOnPhone={!next}
      title={
        pickCount > 0
          ? `${countWord(pickCount)} got out of the box.`
          : `That was episode ${episode.number}.`
      }
    >
      {next ? `Episode ${episode.number} has ended. ` : ""}
      Watch the reviews
      {votingOpen ? ", then vote for the pick you liked most" : ""}.
      {waiting <= NEARLY_EMPTY
        ? " The box is nearly empty again, so get in early."
        : " The next stream picks from the box you see here."}
    </Pitch>
  );
}

export function Hero(props: HeroProps) {
  const { state, waiting } = props;

  return (
    <section className="mx-auto grid w-full max-w-[90rem] items-center gap-5 overflow-x-clip px-5 pt-6 pb-11 md:grid-cols-[minmax(0,41fr)_minmax(0,59fr)] md:gap-9 md:px-12 md:pt-8 md:pb-16">
      {state.phase === "before" ? (
        <Before next={state.next} nextIsSoon={props.nextIsSoon} />
      ) : null}
      {state.phase === "live" ? (
        <Live
          episode={state.episode}
          latestPick={props.latestPick}
          pickCount={props.pickCount}
        />
      ) : null}
      {state.phase === "after" ? (
        <After
          episode={state.episode}
          next={state.next}
          nextIsSoon={props.nextIsSoon}
          pickCount={props.pickCount}
          votingOpen={props.votingOpen}
          waiting={waiting}
        />
      ) : null}
      <ClawWindow waiting={waiting} />
      {/* Stays in place while the rest is swapped, so the change is read out. */}
      <p className="sr-only" role="status">
        {state.phase === "live" ? "OrcDev is live now." : null}
        {state.phase === "after" ? "The stream has ended." : null}
      </p>
    </section>
  );
}
