import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import logo from "@/public/toy-drop/orcdev-logo.webp";
import { Account } from "./account";
import { MobileMenu } from "./mobile-menu";
import { headerLinks } from "./nav";
import { CurrentNavLinks, NavLinks } from "./nav-links";

export function SiteHeader() {
  return (
    <header className="relative z-10 mx-auto flex w-full max-w-[90rem] items-start justify-between gap-x-3 gap-y-3 sm:gap-x-6 px-5 pt-5 max-lg:flex-wrap md:px-12 md:pt-6">
      <Link
        className="flex items-start gap-1.5 rounded-lg font-display text-[clamp(1.0625rem,calc(7.5vw-0.4375rem),1.4375rem)] leading-none [--subtitle:clamp(0.75rem,3.75vw,0.875rem)] min-[24rem]:gap-2.5 md:gap-3 md:text-[1.6875rem] md:[--subtitle:1rem]"
        href="/"
      >
        {/* As tall as the title, the gap and the subtitle. Both shrink on a narrow
            phone, with room to spare: browsers differ in how wide text gets. */}
        <Image
          alt=""
          className="h-[calc(1em+0.25rem+1.375*var(--subtitle))] w-auto shrink-0"
          loading="eager"
          src={logo}
          unoptimized
        />
        <span>
          The Orc Machine
          <span className="mt-1 block font-sans font-semibold text-(length:--subtitle) leading-snug">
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
      {/* Out of the flow, so nothing moves once it is known who is signed in. */}
      <Account className="absolute top-4 right-12 hidden max-w-60 lg:block min-[84rem]:top-13" />
      <MobileMenu />
    </header>
  );
}
