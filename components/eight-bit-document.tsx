import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";

import "@/app/globals.css";
import "@/app/retro-globals.css";
import { NuqsAdapter } from "nuqs/adapters/next/app";

import "@/components/ui/8bit/styles/retro.css";

import { Analytics } from "@vercel/analytics/next";
import { ActiveThemeProvider } from "@/components/active-theme";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SignedOutWatcher } from "@/components/signed-out-watcher";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

/** The current 8-bit look: themes, pixel font, header and footer. */
export function EightBitDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} flex min-h-screen flex-col antialiased`}
      >
        <NuqsAdapter>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            disableTransitionOnChange
            enableSystem
          >
            <ActiveThemeProvider>
              <Header />
              <div className="mx-auto w-full max-w-[1400px] flex-1 border-r border-l border-dashed">
                <div className="p-4 px-6">{children}</div>
                <Toaster />
              </div>
              <Footer />
              <SignedOutWatcher />
              <Analytics />
            </ActiveThemeProvider>
          </ThemeProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
