"use client";

import { Notice } from "@/components/toy-drop/notice";
import { useSession } from "@/lib/auth-client";

/**
 * For the sign-in page after a sign-out. Its address stays the same after
 * signing in again, so this asks whether somebody is signed in.
 */
export function SignedOutNotice() {
  return useSession().data ? null : (
    <Notice role="status" title="You are signed out." tone="success">
      <p>GitHub asks which account to use when you sign in again.</p>
    </Notice>
  );
}
