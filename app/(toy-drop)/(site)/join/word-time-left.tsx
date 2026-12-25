"use client";

import { TimeLeft } from "./time-left";
import { useSafeRefresh } from "./use-safe-refresh";

/** The time left to join in. At zero the page shows that the word is closed. */
export function WordTimeLeft({ seconds }: { seconds: number }) {
  const refresh = useSafeRefresh();
  return <TimeLeft onEnd={() => refresh()} seconds={seconds} />;
}
