"use client";

import { useSyncExternalStore } from "react";

const noChanges = () => () => undefined;

function format(iso: string, timeZone?: string) {
  return new Date(iso).toLocaleString("en-US", {
    day: "numeric",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "short",
    timeZone,
    timeZoneName: "short",
    weekday: "long",
  });
}

/** A stream's start in the visitor's own time zone. UTC until the page loads. */
export function StreamTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noChanges,
    () => format(iso),
    () => format(iso, "UTC")
  );

  return <time dateTime={iso}>{text}</time>;
}
