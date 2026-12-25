import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn(
        "animate-pulse rounded-2xl bg-ink/15 motion-reduce:animate-none",
        className
      )}
      {...props}
    />
  );
}
