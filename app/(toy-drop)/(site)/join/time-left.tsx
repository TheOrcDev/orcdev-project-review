"use client";

import { useEffect, useEffectEvent, useState } from "react";

const TRY_AGAIN_MS = 5000;

function format(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Counts down from the server's time. */
export function TimeLeft({
  onEnd,
  seconds,
}: {
  /** Asked at zero, and again until it returns true. */
  onEnd: () => Promise<boolean>;
  seconds: number;
}) {
  const [left, setLeft] = useState(seconds);
  const end = useEffectEvent(onEnd);

  useEffect(() => {
    const endsAt = performance.now() + seconds * 1000;
    let nextTry = endsAt;
    const timer = setInterval(async () => {
      const now = performance.now();
      setLeft(Math.max(0, Math.ceil((endsAt - now) / 1000)));
      if (now < nextTry) {
        return;
      }
      nextTry = now + TRY_AGAIN_MS;
      if (await end()) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds]);

  return (
    <p className="font-bold">
      Closes in{" "}
      <span className="tabular-nums" role="timer">
        {format(left)}
      </span>
    </p>
  );
}
