import type { Episode as StreamEpisode } from "@/server/episode-queries";

export interface Recording {
  /** Like "3rd March 2026". Null for an old video added without a date. */
  date: string | null;
  episode: number;
  url: string;
}

const VIDEO_ID_RE = /(?:\/live\/|[?&]v=|youtu\.be\/)([\w-]+)/;
/** Late streams end after midnight in UTC, so the day is OrcDev's. */
const HOME_TIME_ZONE = "Europe/Berlin";

/** Where to watch an episode, best place first. */
export function streamLinks(
  episode: Pick<StreamEpisode, "twitchUrl" | "xUrl" | "youtubeUrl">
) {
  return [
    { name: "YouTube", url: episode.youtubeUrl },
    { name: "Twitch", url: episode.twitchUrl },
    { name: "X", url: episode.xUrl },
  ].flatMap(({ name, url }) => (url ? [{ name, url }] : []));
}

/**
 * Adds stored YouTube videos to the hand-edited list, each one once. Twitch and
 * X links stay out: they often lead to a channel and not to one recording.
 */
export function mergeRecordings(
  byHand: Recording[],
  stored: StreamEpisode[]
): Recording[] {
  const known = new Set(byHand.map(({ url }) => videoId(url)));
  const added: Recording[] = [];
  for (const { number, startsAt, status, youtubeUrl } of stored) {
    if (status !== "ended" || !youtubeUrl) {
      continue;
    }
    const id = videoId(youtubeUrl);
    if (!known.has(id)) {
      known.add(id);
      added.push({
        date: startsAt ? longDate(new Date(startsAt)) : null,
        episode: number,
        url: youtubeUrl,
      });
    }
  }

  return [...byHand, ...added].sort((a, b) => b.episode - a.episode);
}

function videoId(url: string): string {
  return VIDEO_ID_RE.exec(url)?.[1] ?? url;
}

function longDate(date: Date): string {
  const part = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleString("en-US", { ...options, timeZone: HOME_TIME_ZONE });
  const day = Number(part({ day: "numeric" }));
  return `${day}${ordinal(day)} ${part({ month: "long" })} ${part({ year: "numeric" })}`;
}

function ordinal(day: number): string {
  const rule = new Intl.PluralRules("en", { type: "ordinal" }).select(day);
  return {
    few: "rd",
    many: "th",
    one: "st",
    other: "th",
    two: "nd",
    zero: "th",
  }[rule];
}
