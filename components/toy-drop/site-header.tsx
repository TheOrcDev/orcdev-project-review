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
        className="flex items-start gap-1.5 rounded-lg font-display text-[clamp(1.0625rem,calc(7.5vw-0.4375rem),1.4375rem)] leading-none min-[24rem]:gap-2.5 md:gap-3 md:text-[1.6875rem]"
        href="/"
      >
        {/* As tall as the title, the gap and the subtitle. Both shrink on a narrow
            phone, with room to spare: browsers differ in how wide text gets. */}
        <Image
          alt=""
          className="h-[calc(1.816em+0.25rem)] w-auto shrink-0"
          loading="eager"
          src={logo}
          unoptimized
        />
        <span>
          The Orc Machine
          {/* As wide as the title at any size: the font size gets it almost there,
              spreading the letters does the rest, and the shift lines them up. */}
          <span className="relative left-[-0.026em] mt-1 block w-0 min-w-full text-justify font-sans font-semibold text-[0.68em] leading-[1.2] [text-align-last:justify] [text-justify:inter-character]">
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
