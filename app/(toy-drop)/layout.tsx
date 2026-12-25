import { Analytics } from "@vercel/analytics/next";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import type { ReactNode } from "react";
import { SignedOutWatcher } from "@/components/signed-out-watcher";
import { toyDropFonts } from "@/components/toy-drop/fonts";
import { Toaster } from "@/components/toy-drop/toaster";
import "./toy-drop.css";

export { siteMetadata as metadata } from "@/config/site-metadata";

/**
 * Clean frame for the new pages: no 8-bit themes, fonts, header or footer.
 * Pages with a header and footer go in the (site) folder next to this file.
 */
export default function ToyDropLayout({ children }: { children: ReactNode }) {
  return (
    <html className={toyDropFonts} lang="en">
      <body>
        <NuqsAdapter>{children}</NuqsAdapter>
        <SignedOutWatcher />
        <Toaster />
        <Analytics />
      </body>
    </html>
  );
}
