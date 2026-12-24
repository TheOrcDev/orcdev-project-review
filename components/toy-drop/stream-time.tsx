"use client";

import { useSyncExternalStore } from "react";

/** OrcDev's time zone, for the server and the first paint. */
export const HOME_TIME_ZONE = "Europe/Berlin";

const noChanges = () => () => undefined;

/** "Sun 27 Dec, 22:35 CET". Without a time zone it uses the visitor's own. */
export function formatStreamTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    timeZone,
    timeZoneName: "short",
    weekday: "short",
  }).format(new Date(iso));
}

/** A stream's start in the visitor's own time zone. */
export function StreamTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noChanges,
    () => formatStreamTime(iso),
    () => formatStreamTime(iso, HOME_TIME_ZONE)
  );

  return <time dateTime={iso}>{text}</time>;
}
