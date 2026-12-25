"use client";

import { useSyncExternalStore } from "react";

const NO_DATE = "follow for the date";
const SOON = "starting soon";
const HOME_TIME_ZONE = "Europe/Berlin";
const MAX_TIMEOUT_MS = 2_147_483_647;
/** Timers can fire a little early, so aim just past the start. */
const TIMER_MARGIN_MS = 50;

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

/** Calls back once the start has passed, and re-arms if a timer was early. */
function onStart(startsAt: string | null, callback: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  function arm() {
    const left = startsAt ? Date.parse(startsAt) - Date.now() : 0;
    if (left <= 0) {
      callback();
      return;
    }
    timer = setTimeout(arm, Math.min(left + TIMER_MARGIN_MS, MAX_TIMEOUT_MS));
  }

  arm();
  return () => clearTimeout(timer);
}

/**
 * The next stream in the visitor's own time. The server and the first paint use
 * OrcDev's time zone. A date that has passed is never shown: the page can be a
 * few minutes old, so close to the start the server sends no time at all, and
 * an open page drops the date by itself.
 */
export function NextStream({
  isSoon,
  startsAt,
}: {
  isSoon: boolean;
  startsAt: string | null;
}) {
  const text = useSyncExternalStore(
    (callback) => onStart(startsAt, callback),
    () =>
      startsAt && Date.parse(startsAt) > Date.now()
        ? format(startsAt)
        : NO_DATE,
    () => {
      if (!startsAt) {
        return NO_DATE;
      }
      return isSoon ? SOON : format(startsAt, HOME_TIME_ZONE);
    }
  );
  const isDate = startsAt && text !== NO_DATE && text !== SOON;

  return (
    <span>
      Next stream: {isDate ? <time dateTime={startsAt}>{text}</time> : text}
    </span>
  );
}
