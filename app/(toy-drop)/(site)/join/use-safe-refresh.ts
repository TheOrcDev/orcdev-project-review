"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import {
  readStreamSignal,
  type StreamSignal,
} from "@/components/toy-drop/stream-signal";

/** Loads the page's state again, but only when the site can be reached. */
export function useSafeRefresh() {
  const router = useRouter();

  return useCallback(
    async (isWorthIt: (signal: StreamSignal) => boolean = () => true) => {
      const signal = await readStreamSignal();
      if (!(signal && isWorthIt(signal))) {
        return false;
      }
      router.refresh();
      return true;
    },
    [router]
  );
}
