import type { NextConfig } from "next";
import { withResponseHeaders } from "./config/response-headers";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // TypeScript 7 has no JavaScript compiler API; Next typechecks via `tsc`.
  experimental: {
    useTypeScriptCli: true,
  },
};

export default withResponseHeaders(nextConfig);
