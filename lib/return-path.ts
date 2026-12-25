import { VOTING_ENABLED } from "@/config/voting";

const DEFAULT_PATH = VOTING_ENABLED ? "/vote" : "/";
// Any address does. It only shows whether the path leaves the site.
const SITE = "https://site.invalid";

/** Where to go after signing in: a page of this site, or the default. */
export function toReturnPath(path: string | null | undefined): string {
  if (!path?.startsWith("/")) {
    return DEFAULT_PATH;
  }
  // The same parser the browser uses, so odd spellings mean the same here.
  const url = URL.canParse(path, SITE) ? new URL(path, SITE) : null;
  return url?.origin === SITE && !url.pathname.startsWith("//")
    ? url.pathname + url.search + url.hash
    : DEFAULT_PATH;
}
