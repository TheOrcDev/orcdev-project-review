"use client";

import { useSyncExternalStore } from "react";

/** OrcDev's time zone, for the server and the first paint. */
export const HOME_TIME_ZONE = "Europe/Berlin";

const noChanges = () => () => undefined;

/**
 * "Sun 27 Dec, 22:35 CET". Without a time zone it uses the visitor's own.
 * Put together by hand, because browsers and the server place commas differently.
 */
export function formatStreamTime(iso: string, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    timeZone,
    timeZoneName: "short",
    weekday: "short",
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("weekday")} ${get("day")} ${get("month")}, ${get("hour")}:${get("minute")} ${get("timeZoneName")}`;
}

/** A stream's start in the visitor's own time zone. */
export function StreamTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noChanges,
    () => formatStreamTime(iso),
    () => formatStreamTime(iso, HOME_TIME_ZONE)
  );

  // A browser may name the same time zone differently than the server does.
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
