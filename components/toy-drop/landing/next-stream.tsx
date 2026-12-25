"use client";

import { useSyncExternalStore } from "react";
import { LATE_MS } from "@/lib/stream-times";
import { StreamTime } from "../stream-time";

const MAX_TIMEOUT_MS = 2_147_483_647;
/** Timers can fire a little early, so aim just past the moment. */
const TIMER_MARGIN_MS = 50;

type Stage = "ahead" | "over" | "soon";

function stageOf(startsAt: string | null): Stage {
  const late = startsAt ? Date.now() - Date.parse(startsAt) : LATE_MS;
  if (late < 0) {
    return "ahead";
  }
  return late < LATE_MS ? "soon" : "over";
}

/** Calls back at the start and when it is too late to still say "soon". */
function onStage(startsAt: string | null, callback: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  function arm() {
    const late = startsAt ? Date.now() - Date.parse(startsAt) : LATE_MS;
    if (late >= LATE_MS) {
      return;
    }
    const left = late < 0 ? -late : LATE_MS - late;
    timer = setTimeout(
      () => {
        callback();
        arm();
      },
      Math.min(left + TIMER_MARGIN_MS, MAX_TIMEOUT_MS)
    );
  }

  arm();
  return () => clearTimeout(timer);
}

/**
 * When the next stream starts, in the visitor's own time. A time that has
 * passed is never shown: the page can be a few minutes old, so close to the
 * start the server already says "soon", and an open page changes by itself.
 */
export function StreamStart({
  isSoon,
  startsAt,
}: {
  isSoon: boolean;
  startsAt: string | null;
}) {
  const stage = useSyncExternalStore<Stage>(
    (callback) => onStage(startsAt, callback),
    () => stageOf(startsAt),
    () => (startsAt ? "ahead" : "over")
  );

  if (!startsAt || stage === "over") {
    return "follow for the date";
  }
  return isSoon || stage === "soon" ? (
    "starting soon"
  ) : (
    <StreamTime iso={startsAt} />
  );
}

export function NextStream(props: {
  isSoon: boolean;
  startsAt: string | null;
}) {
  return (
    <span>
      Next stream: <StreamStart {...props} />
    </span>
  );
}
