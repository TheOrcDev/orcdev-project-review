/** The one address a sign-in belongs to. Cookies do not reach the others. */
export const SIGN_IN_ADDRESS =
  process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

/** Only in the browser. */
export function isSignInAddress(): boolean {
  return location.origin === new URL(SIGN_IN_ADDRESS).origin;
}
