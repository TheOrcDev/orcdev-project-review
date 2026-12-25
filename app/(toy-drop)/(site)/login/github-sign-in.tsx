"use client";

import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Button, type ButtonProps } from "@/components/toy-drop/button";
import { Notice } from "@/components/toy-drop/notice";
import { signIn } from "@/lib/auth-client";
import { signInPageElsewhere } from "@/lib/other-address";

export function GitHubSignInButton(props: ButtonProps) {
  return (
    <Button size="lg" {...props}>
      <svg
        aria-hidden
        className="size-6 shrink-0"
        fill="currentColor"
        viewBox="0 0 24 24"
      >
        <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
      </svg>
      Sign in with GitHub
    </Button>
  );
}

const noChanges = () => () => undefined;

export function GitHubSignIn() {
  const query = useSearchParams();
  const callbackURL = query.get("callbackURL") ?? undefined;
  const signedOut = query.has("signedOut");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const elsewhere = useSyncExternalStore(
    noChanges,
    () => signInPageElsewhere(callbackURL),
    () => null
  );

  async function handleSignIn() {
    if (elsewhere) {
      location.assign(elsewhere);
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await signIn.social({
        // GitHub would take the same account again without asking.
        additionalParams: signedOut ? { prompt: "select_account" } : undefined,
        callbackURL,
        provider: "github",
      });
      setFailed(Boolean(error));
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <>
      {signedOut ? (
        <Notice role="status" title="You are signed out." tone="success">
          <p>GitHub asks which account to use when you sign in again.</p>
        </Notice>
      ) : null}
      <GitHubSignInButton busy={busy} onClick={handleSignIn} />
      {elsewhere ? (
        <p>
          Sign-in opens on {new URL(elsewhere).host}, and you stay there
          afterwards.
        </p>
      ) : null}
      {failed ? (
        <Notice tone="error">
          GitHub sign-in did not start. Check your connection and try again.
        </Notice>
      ) : null}
    </>
  );
}
