"use client";

import { useEffect } from "react";
import { onSignedOutElsewhere } from "@/lib/signed-out";

/**
 * Loads the page again when it is older than the last sign-out: in other tabs,
 * and when the back button brings back a page from the browser's memory. So no
 * page keeps showing an account that is gone, or anything only for admins.
 */
export function SignedOutWatcher() {
  useEffect(onSignedOutElsewhere, []);
  return null;
}
