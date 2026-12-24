"use client";

import { useSyncExternalStore } from "react";

const NO_DATE = "follow for the date";
const HOME_TIME_ZONE = "Europe/Berlin";
const MAX_TIMEOUT_MS = 2_147_483_647;

function format(startsAt: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    timeZone,
    timeZoneName: "short",
    weekday: "short",
  }).format(new Date(startsAt));
}

/**
 * The next stream in the visitor's own time. The server and the first paint use
 * OrcDev's time zone. Once the start has passed it no longer shows a date, also
 * on a page that was left open.
 */
export function NextStream({ startsAt }: { startsAt: string | null }) {
  const text = useSyncExternalStore(
    (onChange) => {
      const left = startsAt ? Date.parse(startsAt) - Date.now() : 0;
      if (left <= 0 || left > MAX_TIMEOUT_MS) {
        return () => undefined;
      }
      const timer = setTimeout(onChange, left);
      return () => clearTimeout(timer);
    },
    () =>
      startsAt && Date.parse(startsAt) > Date.now()
        ? format(startsAt)
        : NO_DATE,
    () => (startsAt ? format(startsAt, HOME_TIME_ZONE) : NO_DATE)
  );

  return (
    <span>
      Next stream:{" "}
      {startsAt && text !== NO_DATE ? (
        <time dateTime={startsAt}>{text}</time>
      ) : (
        text
      )}
    </span>
  );
}
