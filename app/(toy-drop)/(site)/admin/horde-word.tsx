"use client";

import { useRouter } from "next/navigation";
import { type SyntheticEvent, useEffect, useState, useTransition } from "react";
import { Badge } from "@/components/toy-drop/badge";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { TextField } from "@/components/toy-drop/field";
import { Notice } from "@/components/toy-drop/notice";
import { closeHordeWord, openHordeWord, saveHordeWord } from "@/server/horde";
import { TimeLeft } from "../join/time-left";
import { ShowWord } from "./show-word";

const COUNT_EVERY_MS = 5000;

type Result = Awaited<ReturnType<typeof saveHordeWord>>;

const NO_ANSWER: Result = {
  message: "No answer from the server. Reload to see what was saved.",
  ok: false,
};

interface HordeWordProps {
  entries: number;
  hasWord: boolean;
  /** Drops when a joined project is picked, so only OrcDev may see it. */
  inDraw: number;
  isDrawn: boolean;
  isOpen: boolean;
  secondsLeft: number;
}

export function HordeWord({
  entries,
  hasWord,
  inDraw,
  isDrawn,
  isOpen,
  secondsLeft,
}: HordeWordProps) {
  const router = useRouter();
  const [problem, setProblem] = useState<Extract<Result, { ok: false }>>();
  const [busy, startSaving] = useTransition();

  // Keeps the number of makers up to date while they join in.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const timer = setInterval(() => router.refresh(), COUNT_EVERY_MS);
    return () => clearInterval(timer);
  }, [isOpen, router]);

  function run(action: () => Promise<Result>, onSaved?: () => void) {
    startSaving(async () => {
      const result = await action().catch(() => NO_ANSWER);
      setProblem(result.ok ? undefined : result);
      if (result.ok) {
        onSaved?.();
        router.refresh();
      }
    });
  }

  function handleSave(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const word = String(new FormData(form).get("word") ?? "");
    run(
      () => saveHordeWord(word),
      () => form.reset()
    );
  }

  return (
    <Card className="flex flex-col items-start gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl">Secret word for the Horde pick</h2>
        {isOpen ? <Badge tone="leaf">Open</Badge> : null}
      </div>

      {isOpen ? (
        <>
          <TimeLeft seconds={secondsLeft} />
          <ShowWord />
          <Button busy={busy} onClick={() => run(closeHordeWord)}>
            Close the word
          </Button>
        </>
      ) : (
        <>
          <p>
            {hasWord
              ? "A word is saved. It stays hidden until you open it, so nobody can read it off your stream. Forgot it? Save a new one."
              : "Save the word before the stream. Say it on stream when you open it."}
          </p>
          <form
            className="flex w-full flex-col items-start gap-4"
            noValidate
            onSubmit={handleSave}
          >
            <div className="w-full">
              {/* Dots, but no password field: browsers would offer to save it. */}
              <TextField
                autoCapitalize="none"
                autoComplete="off"
                className="[-webkit-text-security:disc]"
                error={problem?.fields?.word}
                label={hasWord ? "New word" : "Word"}
                name="word"
                spellCheck={false}
              />
            </div>
            <Button busy={busy} type="submit" variant="secondary">
              Save the word
            </Button>
          </form>
          {hasWord ? (
            <Button busy={busy} onClick={() => run(openHordeWord)}>
              Open the word now
            </Button>
          ) : null}
        </>
      )}

      {problem ? <Notice tone="error">{problem.message}</Notice> : null}

      <p className="font-bold">
        {isDrawn
          ? "This stream already had its Horde pick."
          : `Joined in: ${entries}. In the draw: ${inDraw}.`}
      </p>
    </Card>
  );
}
