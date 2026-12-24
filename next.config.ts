import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // The old and new looks have separate root layouts, so the 404 page for
    // unmatched addresses lives in app/global-not-found.tsx.
    globalNotFound: true,
    // TypeScript 7 has no JavaScript compiler API; Next typechecks via `tsc`.
    useTypeScriptCli: true,
  },
};

export default nextConfig;
