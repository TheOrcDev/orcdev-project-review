"use client";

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
import type { JoinHordeReason, JoinHordeResult } from "@/lib/horde-rules";
import { joinHorde } from "@/server/horde";
import { useSafeRefresh } from "./use-safe-refresh";
import { WordTimeLeft } from "./word-time-left";

type Failure = Extract<JoinHordeResult, { ok: false }>;

const NOT_SENT: Failure = {
  message: "That was not sent. Check your connection and try again.",
  ok: false,
  reason: "error",
};

/** The box a problem belongs to. Other problems show above the button. */
const FIELD_OF: Partial<Record<JoinHordeReason, "githubRepoUrl" | "word">> = {
  not_in_queue: "githubRepoUrl",
  project_already_in: "githubRepoUrl",
  wrong_word: "word",
};

/** The page itself has news: who joined in, or that the word is closed. */
const REFRESH_AFTER = new Set<JoinHordeReason>(["closed", "person_already_in"]);

function Joined({
  name,
  takeFocus,
}: {
  /** Missing for a moment, until the page has caught up. */
  name: string | null;
  takeFocus: boolean;
}) {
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
        <strong>{name ?? "Your project"}</strong> joined in. It also keeps its
        normal chance in every other pick. Enjoy the stream!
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
  const refresh = useSafeRefresh();
  const [failure, setFailure] = useState<Failure>();
  const [sent, setSent] = useState(false);
  const [busy, startSending] = useTransition();

  const reason = failure ? failure.reason : null;
  const field = reason ? FIELD_OF[reason] : undefined;
  const fieldError = failure && field ? { [field]: failure.message } : {};

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    startSending(async () => {
      setFailure(undefined);
      try {
        const result = await joinHorde({
          githubRepoUrl: String(data.get("githubRepoUrl") ?? ""),
          word: String(data.get("word") ?? ""),
        });
        if (!result.ok) {
          setFailure(result);
          const problem = FIELD_OF[result.reason];
          if (problem) {
            form.querySelector<HTMLElement>(`[name="${problem}"]`)?.focus();
          }
          // The page then shows the project this person joined in with.
          if (REFRESH_AFTER.has(result.reason)) {
            refresh();
          }
          return;
        }
        setSent(true);
        refresh();
      } catch {
        setFailure(NOT_SENT);
      }
    });
  }

  if (projectName || sent) {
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
          <WordTimeLeft seconds={secondsLeft} />
        </div>
        <TextField
          autoCapitalize="none"
          autoComplete="off"
          error={fieldError.word}
          hint="Capital letters and extra spaces don’t matter."
          label="The secret word"
          name="word"
          spellCheck={false}
        />
        <TextField
          autoCapitalize="none"
          autoComplete="url"
          error={fieldError.githubRepoUrl}
          hint={
            reason === "not_in_queue" ? (
              <TextLink href="/submit-project">Submit it first</TextLink>
            ) : (
              "The same link you submitted."
            )
          }
          inputMode="url"
          label="GitHub repository URL"
          name="githubRepoUrl"
          placeholder="github.com/username/repo"
          spellCheck={false}
        />
        {failure && !field ? (
          <Notice className="items-start" tone="error">
            <p>{failure.message}</p>
            {failure.reason === "signed_out" ? (
              <TextLink href="/login?callbackURL=/join">Sign in again</TextLink>
            ) : null}
          </Notice>
        ) : null}
        <Button busy={busy} className="w-full sm:w-fit" size="lg" type="submit">
          {busy ? "Joining in…" : "Join in"}
        </Button>
      </form>
    </Card>
  );
}
