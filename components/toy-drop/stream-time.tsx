"use client";

import { useSyncExternalStore } from "react";

/** OrcDev's time zone, for the server and the first paint. */
export const HOME_TIME_ZONE = "Europe/Berlin";

const noChanges = () => () => undefined;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * "Sun 27 Dec, 22:35 CET". Without a time zone it uses the visitor's own.
 * Put together by hand, because browsers and the server punctuate dates and
 * shorten months differently.
 */
export function formatStreamTime(iso: string, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "numeric",
    timeZone,
    timeZoneName: "short",
    weekday: "short",
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const month = MONTHS[Number(get("month")) - 1];

  // A day next to a numeric month comes back as "06", hence Number().
  return `${get("weekday")} ${Number(get("day"))} ${month}, ${get("hour")}:${get("minute")} ${get("timeZoneName")}`;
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
