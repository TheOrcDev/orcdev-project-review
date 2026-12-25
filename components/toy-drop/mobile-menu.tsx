"use client";

import { Suspense, useEffect, useRef } from "react";
import { Account } from "./account";
import { Button } from "./button";
import { footerLinks, outsideLinks } from "./nav";
import { CurrentNavLinks, NavLinks } from "./nav-links";
import { TextLink } from "./text-link";

/** From here on the header shows its own links (Tailwind's lg). */
const WIDE_QUERY = "(min-width: 64rem)";

const linkClass = "block py-2 font-display text-[1.75rem] leading-tight";

/** A native modal dialog: it traps focus, closes on Escape and returns focus. */
export function MobileMenu() {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  // A menu left open while the window grows would block the page behind it.
  useEffect(() => {
    const wide = matchMedia(WIDE_QUERY);
    const onChange = () => wide.matches && dialog.current?.close();
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, []);

  return (
    <>
      <Button
        aria-haspopup="dialog"
        className="max-[22rem]:px-3 lg:hidden"
        onClick={() => dialog.current?.showModal()}
        size="sm"
        variant="secondary"
      >
        Menu
      </Button>
      <dialog
        aria-label="Menu"
        className="toy-menu m-0 ml-auto h-dvh max-h-none w-full max-w-sm overflow-y-auto overscroll-contain bg-box p-5 text-ink"
        ref={dialog}
      >
        <div className="flex justify-end">
          <Button onClick={close} size="sm" variant="secondary">
            Close
          </Button>
        </div>
        <nav aria-label="All pages" className="mt-4">
          <ul>
            <Suspense
              fallback={
                <NavLinks
                  className={linkClass}
                  links={footerLinks}
                  onNavigate={close}
                />
              }
            >
              <CurrentNavLinks
                className={linkClass}
                links={footerLinks}
                onNavigate={close}
              />
            </Suspense>
          </ul>
        </nav>
        <Account className="mt-6" />
        <ul className="mt-6 flex flex-wrap gap-x-6 pb-6">
          {outsideLinks.map((link) => (
            <li key={link.href}>
              <TextLink className="inline-block py-2.5" href={link.href}>
                {link.label}
              </TextLink>
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}
