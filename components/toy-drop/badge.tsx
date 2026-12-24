import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { type Tone, toneClass } from "./tones";

export function Badge({
  className,
  tone = "ink",
  ...props
}: ComponentProps<"span"> & { tone?: Tone | "live" }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-2 rounded-lg px-3.5 py-1.5 font-bold text-[0.9375rem] leading-snug",
        tone === "live" ? "bg-red text-white" : toneClass[tone],
        className
      )}
      {...props}
    />
  );
}
