"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { NavLink } from "./nav";
import { prefetchFor } from "./old-pages";

export function NavLinks({
  className,
  current,
  links,
  onNavigate,
}: {
  className?: string;
  current?: string;
  links: NavLink[];
  onNavigate?: () => void;
}) {
  return links.map((link) => {
    const isCurrent =
      current === link.href || current?.startsWith(`${link.href}/`);

    return (
      <li key={link.href}>
        <Link
          aria-current={isCurrent ? "page" : undefined}
          className={cn(
            "decoration-[3px] underline-offset-[6px] hover:underline aria-[current=page]:underline",
            className
          )}
          href={link.href}
          onClick={onNavigate}
          prefetch={prefetchFor(link.href)}
        >
          {link.label}
        </Link>
      </li>
    );
  });
}

/** Marks the page you are on. Needs Suspense, because the address is dynamic. */
export function CurrentNavLinks(props: Parameters<typeof NavLinks>[0]) {
  return <NavLinks {...props} current={usePathname()} />;
}
