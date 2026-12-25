"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { readStreamSignal } from "../stream-signal";

const CHECK_MS = 20_000;
const LIVE_CHECK_MS = 10_000;
/** The page can be a moment older than the news, so look again soon. */
const AGAIN_MS = 3000;
const MAX_AGAIN = 3;

/**
 * Keeps an open front page up to date while someone looks at it: the queue, the
 * picks and going live. A hidden tab asks nothing, and at once when it is back.
 */
export function LiveRefresh({
  isLive,
  shown,
}: {
  isLive: boolean;
  shown: string;
}) {
  const router = useRouter();

  useEffect(() => {
    let isGone = false;
    let isAsking = false;
    let again = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function check() {
      if (isAsking || document.visibilityState !== "visible") {
        return;
      }
      clearTimeout(timer);
      isAsking = true;
      const signal = await readStreamSignal();
      isAsking = false;
      if (isGone) {
        return;
      }

      let next = isLive ? LIVE_CHECK_MS : CHECK_MS;
      if (signal && signal.page !== shown) {
        router.refresh();
        if (again < MAX_AGAIN) {
          again += 1;
          next = AGAIN_MS;
        }
      }
      timer = setTimeout(check, next);
    }

    /** A page that comes back from the browser's memory can be old. */
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        check();
      }
    }

    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      isGone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [isLive, router, shown]);

  return null;
}
