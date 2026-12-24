"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

function format(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Counts down from the server's time and reloads the page's state at zero. */
export function TimeLeft({ seconds }: { seconds: number }) {
  const router = useRouter();
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    const end = performance.now() + seconds * 1000;
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      setLeft(next);
      if (next === 0) {
        clearInterval(timer);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);

  return (
    <p className="font-bold">
      Closes in{" "}
      <span className="tabular-nums" role="timer">
        {format(left)}
      </span>
    </p>
  );
}
