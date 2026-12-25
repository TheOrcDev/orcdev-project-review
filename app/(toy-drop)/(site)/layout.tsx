import type { ReactNode } from "react";
import { SiteFooter } from "@/components/toy-drop/site-footer";
import { SiteHeader } from "@/components/toy-drop/site-header";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-3 focus:font-bold focus:text-white"
        href="#content"
      >
        Skip to content
      </a>
      <SiteHeader />
      <div className="flex-1 focus:outline-none" id="content" tabIndex={-1}>
        {children}
      </div>
      <SiteFooter />
    </div>
  );
}
