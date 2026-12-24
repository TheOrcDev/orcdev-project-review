/**
 * Pages that still have the 8-bit frame. Going there is a full page load, so
 * fetching them ahead only wastes 8-bit styles and fonts on a phone. Remove an
 * address once its page has moved, and this file with the last one.
 */
const OLD_PAGES = [
  "/admin",
  "/livestreams",
  "/login",
  "/orc-machine",
  "/reviewed-projects",
  "/stats",
  "/submit-project",
  "/vote",
];

/** For the prefetch prop of a Link: off for old pages, normal for new ones. */
export function prefetchFor(href: string): false | undefined {
  return OLD_PAGES.some((page) => href === page || href.startsWith(`${page}/`))
    ? false
    : undefined;
}
