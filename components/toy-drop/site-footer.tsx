import { footerLinks, outsideLinks } from "./nav";
import { NavLinks } from "./nav-links";
import { TextLink } from "./text-link";

export function SiteFooter() {
  return (
    <footer className="bg-box text-ink">
      <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-7 px-5 pt-12 pb-10 font-semibold text-base md:px-12">
        <nav aria-label="All pages">
          <ul className="flex flex-wrap gap-x-7 gap-y-3">
            <NavLinks links={footerLinks} />
          </ul>
        </nav>
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-4">
          <p>
            Built by <TextLink href="https://orcdev.com">OrcDev</TextLink> and
            the Horde
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-3">
            {outsideLinks.map((link) => (
              <li key={link.href}>
                <TextLink href={link.href}>{link.label}</TextLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
