import { Analytics } from "@vercel/analytics/next";
import type { ReactNode } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import "@/components/ui/8bit/styles/retro.css";
import "./old-picker.css";

export { siteMetadata as metadata } from "@/config/site-metadata";

/** Frame for the old picker, the last page in the 8-bit look. */
export default function OldPickerLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col antialiased">
        <ThemeProvider>
          <div className="mx-auto w-full max-w-[1400px] flex-1 border-r border-l border-dashed">
            <div className="p-4 px-6">{children}</div>
          </div>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
