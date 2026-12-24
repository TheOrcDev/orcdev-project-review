"use client";

import { useRouter } from "next/navigation";
import { type SyntheticEvent, useEffect, useState, useTransition } from "react";
import { Badge } from "@/components/toy-drop/badge";
import { Button } from "@/components/toy-drop/button";
import { TextField } from "@/components/toy-drop/field";
import { Notice } from "@/components/toy-drop/notice";
import type { HordeActionResult } from "@/lib/horde-rules";
import { closeHordeWord, openHordeWord, saveHordeWord } from "@/server/horde";
import { TimeLeft } from "../join/time-left";
import { ShowWord } from "./show-word";

const COUNT_EVERY_MS = 5000;

const NO_ANSWER = "No answer from the server. Try again.";

interface HordeWordProps {
  entries: number;
  hasWord: boolean;
  isDrawn: boolean;
  isOpen: boolean;
  secondsLeft: number;
}

export function HordeWord({
  entries,
  hasWord,
  isDrawn,
  isOpen,
  secondsLeft,
}: HordeWordProps) {
  const router = useRouter();
  const [problem, setProblem] = useState("");
  const [busy, startSaving] = useTransition();

  // Keeps the number of makers up to date while they join in.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const timer = setInterval(() => router.refresh(), COUNT_EVERY_MS);
    return () => clearInterval(timer);
  }, [isOpen, router]);

  function run(action: () => Promise<HordeActionResult>, onSaved?: () => void) {
    startSaving(async () => {
      const result = await action().catch(
        (): HordeActionResult => ({ message: NO_ANSWER, ok: false })
      );
      setProblem(result.ok ? "" : result.message);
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
    <section className="flex flex-col items-start gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl">The secret word</h2>
        {isOpen ? <Badge tone="leaf">Open</Badge> : null}
      </div>

      {isOpen ? (
        <>
          <TimeLeft seconds={secondsLeft} />
          <ShowWord />
          <Button busy={busy} onClick={() => run(closeHordeWord)} size="sm">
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
            className="flex w-full max-w-sm flex-col items-start gap-4"
            noValidate
            onSubmit={handleSave}
          >
            <div className="w-full">
              {/* Dots, but no password field: browsers would offer to save it. */}
              <TextField
                autoCapitalize="none"
                autoComplete="off"
                className="[-webkit-text-security:disc]"
                label={hasWord ? "New word" : "Word"}
                name="word"
                spellCheck={false}
              />
            </div>
            <Button busy={busy} size="sm" type="submit" variant="secondary">
              Save the word
            </Button>
          </form>
          {/* Nobody should join in for a draw that is already over. */}
          {hasWord && !isDrawn ? (
            <Button busy={busy} onClick={() => run(openHordeWord)} size="sm">
              Open the word now
            </Button>
          ) : null}
        </>
      )}

      {problem ? <Notice tone="error">{problem}</Notice> : null}

      <p className="font-bold">
        {isDrawn
          ? "This stream already had its Horde pick."
          : `Joined in: ${entries}`}
      </p>
    </section>
  );
}
