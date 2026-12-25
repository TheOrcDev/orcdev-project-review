"use client";

import { createAuthClient } from "better-auth/react";
import { toReturnPath } from "@/lib/return-path";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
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
