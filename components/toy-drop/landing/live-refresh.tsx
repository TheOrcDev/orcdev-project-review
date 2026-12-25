"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { readStreamSignal } from "../stream-signal";

const CHECK_EVERY_MS = 10_000;

/** During a stream, keeps an open page up to date while someone looks at it. */
export function LiveRefresh({ shown }: { shown: string }) {
  const router = useRouter();

  useEffect(() => {
    let isGone = false;
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") {
        return;
      }
      const signal = await readStreamSignal();
      if (signal && signal.page !== shown && !isGone) {
        router.refresh();
      }
    }, CHECK_EVERY_MS);

    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [router, shown]);

  return null;
}
