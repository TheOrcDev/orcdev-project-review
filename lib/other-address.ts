import { toReturnPath } from "@/lib/return-path";

/** Both addresses show the same site, but a sign-in belongs to this one. */
const SIGN_IN_ADDRESS = "https://review.thehorde.dev";
const OTHER_ADDRESS = "https://review.orcdev.com";

/**
 * On our other address: the sign-in page that works, which then leads to the
 * same page there. Null everywhere else, so previews and local use stay as they
 * are. Only in the browser.
 */
export function signInPageElsewhere(
  callbackURL: string | undefined
): string | null {
  const address = process.env.NEXT_PUBLIC_APP_URL ?? "";
  if (
    location.origin !== OTHER_ADDRESS ||
    !URL.canParse(address) ||
    new URL(address).origin !== SIGN_IN_ADDRESS
  ) {
    return null;
  }
  const url = new URL("/login", SIGN_IN_ADDRESS);
  url.searchParams.set("callbackURL", toReturnPath(callbackURL));
  return url.href;
}
