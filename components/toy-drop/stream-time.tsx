"use client";

import { useSyncExternalStore } from "react";

/** OrcDev's time zone, for the server and for visitors without JavaScript. */
const HOME_TIME_ZONE = "Europe/Berlin";

/**
 * "Tue, Dec 29, 4:00 PM CET" to look at, and the same moment in full words for
 * screen readers. Without a time zone it uses the visitor's own.
 *
 * Its source also runs as a script inside the page, so it must not use anything
 * from outside. Put together by hand, because browsers punctuate differently.
 */
function describeStart(iso: string, timeZone?: string): [string, string] {
  const read = (locale: string, style: "long" | "short") => {
    const parts = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      hour: "numeric",
      hourCycle: "h12",
      minute: "2-digit",
      month: style,
      timeZone,
      timeZoneName: style,
      weekday: style,
    }).formatToParts(new Date(iso));
    return (type: string) =>
      parts.find((part) => part.type === type)?.value ?? "";
  };
  const short = read("en-US", "short");
  const long = read("en-US", "long");
  const time = `${short("hour")}:${short("minute")} ${short("dayPeriod").toUpperCase()}`;
  // Each kind of English knows other names: "CET", "EST", "IST" or "AEST".
  const names = ["en-US", "en-GB", "en-IN", "en-AU"].map((locale) =>
    read(locale, "short")("timeZoneName")
  );
  const zone =
    names.find((name) => name === "GMT" || !name.startsWith("GMT")) ?? names[0];

  return [
    `${short("weekday")}, ${short("month")} ${short("day")}, ${time} ${zone}`,
    `${long("weekday")}, ${long("month")} ${long("day")} at ${time}, ${long("timeZoneName")}`,
  ];
}

/**
 * Writes the visitor's time over the server's. A browser may paint before it
 * gets here, so with JavaScript on, the time and its badge wait for this.
 */
const localize = `(function(){var time=document.currentScript.previousElementSibling;try{(${describeStart.toString()})(time.dateTime).forEach(function(text,index){time.children[index].textContent=text})}catch(e){}time.removeAttribute("data-pending")})()`;

const noChanges = () => () => undefined;

/** A stream's start in the visitor's own time zone. */
export function StreamTime({ iso }: { iso: string }) {
  const isFromServer = useSyncExternalStore<boolean>(
    noChanges,
    () => false,
    () => true
  );
  const [text, spoken] = describeStart(
    iso,
    isFromServer ? HOME_TIME_ZONE : undefined
  );

  // The script has changed all this by the time React compares it.
  return (
    <>
      <time
        className="not-noscript:data-pending:invisible"
        data-pending={isFromServer || undefined}
        dateTime={iso}
        suppressHydrationWarning
      >
        <span aria-hidden suppressHydrationWarning>
          {text}
        </span>
        <span className="sr-only" suppressHydrationWarning>
          {spoken}
        </span>
      </time>
      {isFromServer ? (
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: our own code, nothing from outside
          dangerouslySetInnerHTML={{ __html: localize }}
          suppressHydrationWarning
        />
      ) : null}
    </>
  );
}
