"use client";

import { useSyncExternalStore } from "react";
import { StreamTime } from "../stream-time";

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
 * The next stream in the visitor's own time. A date that has passed is never
 * shown: the page can be a few minutes old, so close to the start it says no
 * time at all, and an open page drops the date by itself.
 */
export function NextStream({
  isSoon,
  startsAt,
}: {
  isSoon: boolean;
  startsAt: string | null;
}) {
  const isAhead = useSyncExternalStore(
    (callback) => onStart(startsAt, callback),
    () => startsAt !== null && Date.parse(startsAt) > Date.now(),
    () => startsAt !== null
  );

  if (!(startsAt && isAhead)) {
    return <span>Next stream: follow for the date</span>;
  }
  return (
    <span>
      Next stream: {isSoon ? "starting soon" : <StreamTime iso={startsAt} />}
    </span>
  );
}
