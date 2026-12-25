import { z } from "zod";

/** Rules for stream details, shared by the admin form and the server. */

const HAS_PROTOCOL = /^[a-z][a-z\d+.-]*:/i;
const SUBDOMAIN = /^(?:www|m|mobile)\./;
const EMPTY_PATH = /^\/*$/;
const MAX_LINK_LENGTH = 500;
const MAX_EPISODE = 9999;
const WHOLE_NUMBER = /^[1-9]\d{0,3}$/;

const TWITCH = ["twitch.tv"];
const X = ["x.com", "twitter.com"];
const YOUTUBE = ["youtube.com", "youtu.be"];

function link(name: string, hosts: string[]) {
  return z.string().transform((input, context) => {
    const text = input.trim();
    if (!text) {
      return null;
    }
    const url = URL.parse(HAS_PROTOCOL.test(text) ? text : `https://${text}`);
    const host = url?.hostname.replace(SUBDOMAIN, "") ?? "";
    if (
      url?.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      EMPTY_PATH.test(url.pathname) ||
      url.href.length > MAX_LINK_LENGTH ||
      !hosts.includes(host)
    ) {
      context.addIssue({ code: "custom", message: `Enter a ${name} link.` });
      return z.NEVER;
    }
    return url.href;
  });
}

export const episodeNumber = z
  .int("Enter an episode number.")
  .min(1, "Enter an episode number.")
  .max(MAX_EPISODE, "Enter an episode number.");

/** An episode number from an address or a form. "25abc" is not one. */
export function parseEpisodeNumber(text: string): number | null {
  return WHOLE_NUMBER.test(text) ? Number(text) : null;
}

/** The stream link of a voting round, with the same rules as an episode's. */
export const streamLink = link("YouTube, Twitch or X", [
  ...YOUTUBE,
  ...TWITCH,
  ...X,
]);

export const episodeStatus = z.enum(["planned", "live", "ended"]);

export const episodeRules = z.object({
  number: episodeNumber,
  /** The status the form showed. It can be old, and then its start is too. */
  shownStatus: episodeStatus,
  /**
   * With a time zone, like `new Date(...).toISOString()`. Null: no date yet.
   * Left out: not edited, so the stored one stays.
   */
  startsAt: z.iso
    .datetime({ error: "Enter a date and time.", offset: true })
    .nullable()
    .optional(),
  /** Links: empty means none. */
  twitchUrl: link("Twitch", TWITCH),
  xUrl: link("X", X),
  youtubeUrl: link("YouTube", YOUTUBE),
});

export type EpisodeInput = z.input<typeof episodeRules>;
export type EpisodeField = keyof EpisodeInput;
export type EpisodeStatus = z.infer<typeof episodeStatus>;

/** Expected problems are returned, because production hides thrown messages. */
export type EpisodeResult =
  | {
      /** The status changed meanwhile, so an edited start was not saved. */
      keptStart?: boolean;
      ok: true;
    }
  | {
      /** Not live yet: the next archive uses this other number. Ask first. */
      archivesAs?: number;
      fields?: Partial<Record<EpisodeField, string>>;
      message: string;
      ok: false;
    };
