"use client";

import { useEffect } from "react";
import { useSafeRefresh } from "./use-safe-refresh";

const CHECK_EVERY_MS = 15_000;

/** Opens the form by itself once the word is open. Asks only while visible. */
export function WaitForWord({ hasFailed = false }: { hasFailed?: boolean }) {
  const refresh = useSafeRefresh();

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        refresh((signal) => signal.isWordOpen || hasFailed);
      }
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [hasFailed, refresh]);

  return null;
}
