"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CHECK_EVERY_MS = 15_000;

/** Looks for an open word during a stream, only while the page is visible. */
export function WaitForWord() {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [router]);

  return null;
}
