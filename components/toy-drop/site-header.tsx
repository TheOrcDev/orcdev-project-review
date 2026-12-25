import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import logo from "@/public/toy-drop/orcdev-logo.webp";
import { MobileMenu } from "./mobile-menu";
import { headerLinks } from "./nav";
import { CurrentNavLinks, NavLinks } from "./nav-links";

export function SiteHeader() {
  return (
    <header className="relative z-10 mx-auto flex w-full max-w-[90rem] items-start justify-between gap-x-2.5 gap-y-3 min-[23rem]:gap-x-6 px-5 pt-5 max-lg:flex-wrap md:px-12 md:pt-6">
      <Link
        className="flex items-start gap-1.5 rounded-lg font-display text-[clamp(1.125rem,calc(10vw-0.8rem),1.4375rem)] leading-none min-[23rem]:gap-2.5 md:gap-3 md:text-[1.6875rem]"
        href="/"
      >
        {/* As tall as the two lines next to it: 1em, the gap and the subtitle. */}
        <Image
          alt=""
          className="h-[calc(1em+1.453rem)] w-auto shrink-0 md:h-[calc(1em+1.625rem)]"
          loading="eager"
          src={logo}
          unoptimized
        />
        <span>
          The Orc Machine
          <span className="mt-1 block font-sans font-semibold text-sm leading-snug md:text-base">
            OrcDev Project Review
          </span>
        </span>
      </Link>
      {/* Next to the logo until there is room beside the claw's cable. */}
      <nav
        aria-label="Main"
        className="mr-auto ml-4 hidden pt-0.5 lg:block min-[84rem]:mr-0"
      >
        <ul className="flex gap-7 font-semibold text-base">
          <Suspense fallback={<NavLinks links={headerLinks} />}>
            <CurrentNavLinks links={headerLinks} />
          </Suspense>
        </ul>
      </nav>
      <MobileMenu />
    </header>
  );
}
