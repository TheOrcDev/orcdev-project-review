"use client";

import {
  useActionState,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { TextField } from "@/components/toy-drop/field";
import { focusFirstError } from "@/components/toy-drop/focus-first-error";
import { Notice } from "@/components/toy-drop/notice";
import { type CreateRoundState, createVotingRound } from "./actions";
import { getRoundSuggestion, type RoundSuggestion } from "./round-suggestion";

const INITIAL_CREATE_ROUND_STATE: CreateRoundState = {};

export function CreateRoundForm({
  suggestion,
}: {
  /** The last episode, while it has no voting round yet. */
  suggestion?: RoundSuggestion;
}) {
  const [state, formAction, isPending] = useActionState(
    createVotingRound,
    INITIAL_CREATE_ROUND_STATE
  );
  // React empties the form after every submit, back to these default values.
  const { fieldErrors } = state;
  // Newer than the page: OrcDev archives in another tab and comes back here.
  const [newer, setNewer] = useState<{
    state: CreateRoundState;
    suggestion?: RoundSuggestion;
  } | null>(null);
  const values =
    state.values ?? (newer?.state === state ? newer.suggestion : suggestion);
  const hasTyped = useRef<boolean>(false);
  const form = useRef<HTMLFormElement>(null);

  // Every failed try brings a new state, also with the same mistakes.
  useEffect(() => {
    hasTyped.current = Boolean(state.values);
    if (state.fieldErrors) {
      focusFirstError(form.current);
    }
  }, [state]);

  /** Only asks for the suggestion, so nothing else on the page can change. */
  const fillIn = useEffectEvent(async () => {
    if (hasTyped.current || document.visibilityState !== "visible") {
      return;
    }
    try {
      const found = await getRoundSuggestion();
      // Somebody may have started to type while the answer was on its way.
      if (!hasTyped.current) {
        setNewer({ state, suggestion: found });
      }
    } catch {
      // No answer. The form stays as it is.
    }
  });

  useEffect(() => {
    const onReturn = () => fillIn();
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, []);

  return (
    <Card>
      <form
        action={formAction}
        className="flex flex-col gap-6 *:scroll-my-6"
        noValidate
        onInput={() => {
          hasTyped.current = true;
        }}
        ref={form}
      >
        <h2 className="text-2xl">Create a voting round</h2>

        {state.error ? <Notice tone="error">{state.error}</Notice> : null}

        <p aria-live="polite" className="sr-only" role="status">
          {isPending ? "Creating voting round" : ""}
        </p>

        <TextField
          defaultValue={values?.batch ?? ""}
          error={fieldErrors?.batch}
          id="batch"
          label="Episode number"
          min={1}
          name="batch"
          placeholder="18"
          required
          type="number"
        />
        <TextField
          defaultValue={values?.title ?? ""}
          error={fieldErrors?.title}
          id="title"
          label="Title"
          name="title"
          placeholder="Episode 18, 3 March 2026"
          required
        />
        <TextField
          defaultValue={values?.livestreamUrl ?? ""}
          error={fieldErrors?.livestreamUrl}
          id="livestreamUrl"
          label="Stream link (optional)"
          name="livestreamUrl"
          placeholder="https://youtube.com/live/..."
          type="url"
        />
        <TextField
          defaultValue={state.values?.durationDays ?? "7"}
          error={fieldErrors?.durationDays}
          id="durationDays"
          label="Voting duration (days)"
          min={1}
          name="durationDays"
          type="number"
        />

        <Button busy={isPending} className="self-start" type="submit">
          {isPending ? "Creating..." : "Create round"}
        </Button>
      </form>
    </Card>
  );
}
