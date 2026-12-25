import Link from "next/link";
import { Suspense } from "react";
import { Account } from "./account";
import { MobileMenu } from "./mobile-menu";
import { headerLinks } from "./nav";
import { CurrentNavLinks, NavLinks } from "./nav-links";

export function SiteHeader() {
  return (
    <header className="relative z-10 mx-auto flex w-full max-w-[90rem] items-start justify-between gap-x-6 gap-y-3 px-5 pt-5 max-lg:flex-wrap md:px-12 md:pt-6">
      <Link
        className="font-display text-[1.4375rem] leading-none md:text-[1.6875rem]"
        href="/"
      >
        The Orc Machine
        <span className="mt-1 block font-sans font-semibold text-sm leading-snug md:text-base">
          OrcDev Project Review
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
