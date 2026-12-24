import { Analytics } from "@vercel/analytics/next";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import type { ReactNode } from "react";
import "./toy-drop.css";

export { siteMetadata as metadata } from "@/config/site-metadata";

/** Clean frame for the new pages: no 8-bit themes, fonts, header or footer. */
export default function ToyDropLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <NuqsAdapter>{children}</NuqsAdapter>
        <Analytics />
      </body>
    </html>
  );
}
