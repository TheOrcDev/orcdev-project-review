"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/toy-drop/button";
import { getOpenHordeWord } from "@/server/horde";

const HIDE_AFTER_MS = 10_000;

/**
 * Shows the open word in big letters for a few seconds, for viewers who can't
 * hear it. The word is fetched on the press and lives only here.
 */
export function ShowWord() {
  const [word, setWord] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, startLoading] = useTransition();

  useEffect(() => {
    if (!word) {
      return;
    }
    const timer = setTimeout(() => setWord(null), HIDE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [word]);

  function handleClick() {
    setFailed(false);
    if (word) {
      setWord(null);
      return;
    }
    startLoading(async () => {
      const answer = await getOpenHordeWord().catch(() => null);
      setWord(answer);
      setFailed(answer === null);
    });
  }

  return (
    <>
      <Button busy={busy} onClick={handleClick} size="sm" variant="secondary">
        {word ? "Hide the word" : "Show the word"}
      </Button>
      <div className="w-full empty:hidden" role="status">
        {word ? (
          <p className="font-display text-[clamp(2.5rem,8vw,5rem)] leading-none [overflow-wrap:anywhere]">
            {word}
          </p>
        ) : null}
        {failed ? <p>The word could not be shown. Is it still open?</p> : null}
      </div>
    </>
  );
}
