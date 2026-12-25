"use client";

import { useState, useSyncExternalStore } from "react";
import { signOut, useSession } from "@/lib/auth-client";
import { isSignInAddress } from "@/lib/sign-in-address";
import { leaveSignedOut } from "@/lib/signed-out";
import { cn } from "@/lib/utils";

const noChanges = () => () => undefined;

/**
 * Who is signed in, with a way out. Empty for everybody else, and on addresses
 * where nobody can sign in, because asking there would only fail.
 */
export function Account({ className }: { className?: string }) {
  const canSignIn = useSyncExternalStore(
    noChanges,
    isSignInAddress,
    () => false
  );
  return canSignIn ? <SignedIn className={className} /> : null;
}

function SignedIn({ className }: { className?: string }) {
  const name = useSession().data?.user.name;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function leave() {
    if (busy) {
      return;
    }
    setBusy(true);
    setFailed(false);
    const isOut = await signOut().then(
      ({ error }) => !error,
      () => false
    );
    if (isOut) {
      leaveSignedOut(signInPath());
      return;
    }
    setBusy(false);
    setFailed(true);
  }

  return name ? (
    <div className={cn("font-semibold text-base", className)}>
      <p className="flex items-center gap-x-4">
        <span className="min-w-0 truncate">
          <span className="sr-only">Signed in as </span>
          {name}
        </span>
        <button
          aria-disabled={busy || undefined}
          className="min-h-11 shrink-0 cursor-pointer font-bold underline decoration-2 underline-offset-[5px] hover:decoration-4"
          onClick={leave}
          type="button"
        >
          {busy ? "Signing out…" : "Sign out"}
        </button>
      </p>
      {failed ? (
        <p className="rounded-lg bg-white px-3 py-2" role="alert">
          You are still signed in. Check your connection and try again.
        </p>
      ) : null}
    </div>
  ) : null;
}

/** The sign-in page says what happened, and leads back here afterwards. */
function signInPath() {
  const { hash, pathname, search } = location;
  const back =
    pathname === "/login"
      ? new URLSearchParams(search).get("callbackURL")
      : pathname + search + hash;
  const query = new URLSearchParams({ signedOut: "true" });
  if (back) {
    query.set("callbackURL", back);
  }
  return `/login?${query}`;
}
