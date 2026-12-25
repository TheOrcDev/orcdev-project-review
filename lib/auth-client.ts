"use client";

import { createAuthClient } from "better-auth/react";
import { toReturnPath } from "@/lib/return-path";
import { SIGN_IN_ADDRESS } from "@/lib/sign-in-address";

export const authClient = createAuthClient({
  baseURL: SIGN_IN_ADDRESS,
  // Asked once per page load. Signing out reaches the other tabs by itself.
  sessionOptions: { refetchOnWindowFocus: false },
});

export const { signOut, useSession } = authClient;

type SocialOptions = Parameters<typeof authClient.signIn.social>[0];

export const signIn = {
  /** Always returns to a page of this site. */
  social: ({ callbackURL, ...options }: SocialOptions) =>
    authClient.signIn.social({
      ...options,
      callbackURL: toReturnPath(callbackURL),
    }),
};
