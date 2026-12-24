import type { NextConfig } from "next";

const RESPONSE_HEADERS = [
  // No other site may show these pages inside its own.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), geolocation=(), microphone=()",
  },
];

/** Adds the usual security headers to every response. */
export const withResponseHeaders = (config: NextConfig): NextConfig => ({
  ...config,
  headers: () => [{ headers: RESPONSE_HEADERS, source: "/:path*" }],
  poweredByHeader: false,
});
