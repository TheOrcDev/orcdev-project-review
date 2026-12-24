"use client";

import { useRouter } from "next/navigation";
import {
  type SyntheticEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { TextField } from "@/components/toy-drop/field";
import { Notice } from "@/components/toy-drop/notice";
import { TextLink } from "@/components/toy-drop/text-link";
import { joinHorde } from "@/server/horde";
import { TimeLeft } from "./time-left";

type Failure = Extract<Awaited<ReturnType<typeof joinHorde>>, { ok: false }>;

const NOT_SENT: Pick<Failure, "message"> = {
  message: "That was not sent. Check your connection and try again.",
};

function NextStep({ reason }: { reason?: Failure["reason"] }) {
  if (reason === "not_in_queue") {
    return <TextLink href="/submit-project">Submit it first</TextLink>;
  }
  if (reason === "signed_out") {
    return <TextLink href="/login?callbackURL=/join">Sign in again</TextLink>;
  }
  return null;
}

function Joined({ name, takeFocus }: { name: string; takeFocus: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);

  // The form is gone, so keyboard and screen reader go on from the news.
  useEffect(() => {
    if (takeFocus) {
      heading.current?.focus();
    }
  }, [takeFocus]);

  return (
    <Card className="flex flex-col gap-4" tone="leaf">
      <h2
        className="text-3xl leading-tight focus:outline-none"
        ref={heading}
        tabIndex={-1}
      >
        You are in the Horde pick.
      </h2>
      <p className="[overflow-wrap:anywhere]">
        <strong>{name}</strong> joined in. It also keeps its normal chance in
        every other pick. Enjoy the stream!
      </p>
    </Card>
  );
}

export function JoinPanel({
  projectName,
  secondsLeft,
}: {
  /** Set once this person has joined in. */
  projectName: string | null;
  secondsLeft: number;
}) {
  const router = useRouter();
  const [failure, setFailure] = useState<Partial<Failure>>();
  const [sent, setSent] = useState(false);
  const [busy, startSending] = useTransition();

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    startSending(async () => {
      setFailure(undefined);
      try {
        const result = await joinHorde({
          githubRepoUrl: String(data.get("githubRepoUrl") ?? ""),
          word: String(data.get("word") ?? ""),
        });
        if (!result.ok) {
          setFailure(result);
          // The page then shows the project this person joined in with.
          if (result.reason === "person_already_in") {
            router.refresh();
          }
          return;
        }
        setSent(true);
        router.refresh();
      } catch {
        setFailure(NOT_SENT);
      }
    });
  }

  if (projectName) {
    return <Joined name={projectName} takeFocus={sent} />;
  }

  return (
    <Card>
      <form
        aria-label="Join the Horde pick"
        className="flex flex-col gap-6"
        noValidate
        onSubmit={handleSubmit}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 className="text-3xl leading-tight">The word is open.</h2>
          <TimeLeft seconds={secondsLeft} />
        </div>
        <TextField
          autoCapitalize="none"
          autoComplete="off"
          error={failure?.fields?.word}
          hint="Capital letters and extra spaces don’t matter."
          label="The secret word"
          name="word"
          spellCheck={false}
        />
        <TextField
          autoCapitalize="none"
          autoComplete="url"
          error={failure?.fields?.githubRepoUrl}
          hint="The same link you submitted."
          inputMode="url"
          label="GitHub repository URL"
          name="githubRepoUrl"
          placeholder="github.com/username/repo"
          spellCheck={false}
        />
        {failure?.message ? (
          <Notice className="items-start" tone="error">
            <p>{failure.message}</p>
            <NextStep reason={failure.reason} />
          </Notice>
        ) : null}
        <Button
          busy={busy || sent}
          className="w-full sm:w-fit"
          size="lg"
          type="submit"
        >
          {busy || sent ? "Joining in…" : "Join in"}
        </Button>
      </form>
    </Card>
  );
}
