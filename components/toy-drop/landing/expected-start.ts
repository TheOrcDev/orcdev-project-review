import type { Episode } from "@/server/episode-queries";

const HOUR_MS = 60 * 60 * 1000;
/** Open pages wait for "Go live" from an hour before the planned start. */
const BEFORE_MS = HOUR_MS;
/** And a good while after it, because streams can start late. */
const AFTER_MS = 3 * HOUR_MS;

/** True while a stream planned for `start` may go live. */
export function isExpected(start: string, now: number): boolean {
  const startsAt = Date.parse(start);
  return startsAt - BEFORE_MS <= now && now <= startsAt + AFTER_MS;
}

/** The planned start to wait for, also when it has just passed. */
export function expectedStart(all: Episode[], now: number): string | null {
  const starts = all.flatMap(({ startsAt, status }) =>
    status === "planned" && startsAt && Date.parse(startsAt) + AFTER_MS >= now
      ? [startsAt]
      : []
  );
  return starts.sort().at(0) ?? null;
}
