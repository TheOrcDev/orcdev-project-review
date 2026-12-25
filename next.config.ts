import type { NextConfig } from "next";
import { withResponseHeaders } from "./config/response-headers";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // The old and new looks have separate root layouts, so the 404 page for
    // unmatched addresses lives in app/global-not-found.tsx.
    globalNotFound: true,
    // TypeScript 7 has no JavaScript compiler API; Next typechecks via `tsc`.
    useTypeScriptCli: true,
  },
  // Both pages became /episodes. Temporary, so browsers do not remember it
  // if the old pages ever come back.
  redirects: () => [
    {
      destination: "/episodes",
      permanent: false,
      source: "/reviewed-projects",
    },
    {
      destination: "/episodes#livestreams",
      permanent: false,
      source: "/livestreams",
    },
  ],
};

export default withResponseHeaders(nextConfig);
