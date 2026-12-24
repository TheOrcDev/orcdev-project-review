"use client";

import { useSyncExternalStore } from "react";
import { formatStreamTime, HOME_TIME_ZONE } from "../stream-time";

const NO_DATE = "follow for the date";
const SOON = "starting soon";
const MAX_TIMEOUT_MS = 2_147_483_647;
/** Timers can fire a little early, so aim just past the start. */
const TIMER_MARGIN_MS = 50;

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
        ? formatStreamTime(startsAt)
        : NO_DATE,
    () => {
      if (!startsAt) {
        return NO_DATE;
      }
      return isSoon ? SOON : formatStreamTime(startsAt, HOME_TIME_ZONE);
    }
  );
  const isDate = startsAt && text !== NO_DATE && text !== SOON;

  // A browser may name a month or time zone differently than the server does.
  return (
    <span>
      Next stream:{" "}
      {isDate ? (
        <time dateTime={startsAt} suppressHydrationWarning>
          {text}
        </time>
      ) : (
        text
      )}
    </span>
  );
}
