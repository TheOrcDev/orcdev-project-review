import { z } from "zod";

/** Rules for stream details, shared by the admin form and the server. */

const HAS_PROTOCOL = /^[a-z][a-z\d+.-]*:/i;
const SUBDOMAIN = /^(?:www|m|mobile)\./;
const EMPTY_PATH = /^\/*$/;
const MAX_LINK_LENGTH = 500;
const MAX_EPISODE = 9999;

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

export const episodeStatus = z.enum(["planned", "live", "ended"]);

export const episodeRules = z.object({
  number: episodeNumber,
  /** With a time zone, like `new Date(...).toISOString()`. Null: no date yet. */
  startsAt: z.iso
    .datetime({ error: "Enter a date and time.", offset: true })
    .nullable(),
  /** Links: empty means none. */
  twitchUrl: link("Twitch", ["twitch.tv"]),
  xUrl: link("X", ["x.com", "twitter.com"]),
  youtubeUrl: link("YouTube", ["youtube.com", "youtu.be"]),
});

export type EpisodeInput = z.input<typeof episodeRules>;
export type EpisodeField = keyof EpisodeInput;
export type EpisodeStatus = z.infer<typeof episodeStatus>;

/** Expected problems are returned, because production hides thrown messages. */
export type EpisodeResult =
  | { ok: true }
  | {
      fields?: Partial<Record<EpisodeField, string>>;
      message: string;
      ok: false;
    };
