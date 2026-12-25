"use client";

import { Toaster as Sonner } from "sonner";

export { toast } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      theme="light"
      toastOptions={{
        style: {
          background: "var(--color-white)",
          border: "2px solid var(--color-ink)",
          borderRadius: "1rem",
          color: "var(--color-ink)",
          fontFamily: "var(--font-sans)",
          fontSize: "1rem",
          fontWeight: 600,
        },
      }}
    />
  );
}
