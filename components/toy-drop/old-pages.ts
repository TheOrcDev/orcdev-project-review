/**
 * Pages that still have the 8-bit frame. Going there is a full page load, so
 * fetching them ahead only wastes 8-bit styles and fonts on a phone. Remove an
 * address once its page has moved, and this file with the last one.
 */
const OLD_PAGES = ["/orc-machine"];

const QUERY_OR_HASH_RE = /[?#]/;

/** For the prefetch prop of a Link: off for old pages, normal for new ones. */
export function prefetchFor(href: string): false | undefined {
  const [path] = href.split(QUERY_OR_HASH_RE);
  return OLD_PAGES.some((page) => path === page || path.startsWith(`${page}/`))
    ? false
    : undefined;
}
