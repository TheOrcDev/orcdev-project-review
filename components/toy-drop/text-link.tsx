import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { prefetchFor } from "./old-pages";

const EXTERNAL_RE = /^https?:/i;

/** Underlined link. Other sites open in a new tab. */
export function TextLink({
  className,
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const external = EXTERNAL_RE.test(href)
    ? { rel: "noopener noreferrer", target: "_blank" }
    : {};

  return (
    <Link
      className={cn(
        "font-bold underline decoration-2 underline-offset-[5px] hover:decoration-4",
        className
      )}
      href={href}
      prefetch={prefetchFor(href)}
      {...external}
      {...props}
    />
  );
}
