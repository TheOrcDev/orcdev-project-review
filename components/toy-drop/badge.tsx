import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { type Tone, toneClass } from "./tones";

/** `tone="live"` has a dot and is only for a stream that is on right now. */
export function Badge({
  children,
  className,
  tone = "ink",
  ...props
}: ComponentProps<"span"> & { tone?: Tone | "live" }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-2 rounded-lg px-3.5 py-1.5 font-bold text-base leading-snug",
        // Its size may still change, see StreamTime.
        "not-noscript:has-[[data-pending]]:invisible",
        tone === "live" ? "bg-red text-white" : toneClass[tone],
        className
      )}
      {...props}
    >
      {tone === "live" ? (
        <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-white" />
      ) : null}
      {children}
    </span>
  );
}
