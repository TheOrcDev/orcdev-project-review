"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { readStreamSignal } from "../stream-signal";
import { isExpected } from "./expected-start";

const LIVE_CHECK_MS = 10_000;
const WAITING_CHECK_MS = 30_000;

/**
 * Keeps an open page up to date while someone looks at it: during a stream, and
 * around a planned start, so that the page goes live by itself.
 */
export function LiveRefresh({
  expectedAt,
  shown,
}: {
  /** The planned start to wait for. Null while the stream is live. */
  expectedAt: string | null;
  shown: string;
}) {
  const router = useRouter();

  useEffect(() => {
    let isGone = false;
    const timer = setInterval(
      async () => {
        if (
          document.visibilityState !== "visible" ||
          (expectedAt && !isExpected(expectedAt, Date.now()))
        ) {
          return;
        }
        const signal = await readStreamSignal();
        if (signal && signal.page !== shown && !isGone) {
          router.refresh();
        }
      },
      expectedAt ? WAITING_CHECK_MS : LIVE_CHECK_MS
    );

    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [expectedAt, router, shown]);

  return null;
}
