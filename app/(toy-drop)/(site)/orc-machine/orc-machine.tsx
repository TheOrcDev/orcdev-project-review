"use client";

import { useState } from "react";
import { ClawMachine } from "@/components/claw/claw-machine";
import { CLAW_DEFAULTS } from "@/components/claw/settings";
import type { ClawToy } from "@/components/claw/types";
import { Button } from "@/components/toy-drop/button";
import { Notice } from "@/components/toy-drop/notice";
import { TextLink } from "@/components/toy-drop/text-link";
import { ArchiveStream } from "./archive-stream";
import { RandomNumber } from "./random-number";
import { usePicks } from "./use-picks";

/** The claw with real picks, and a closed drawer with everything else. */
export function OrcMachine({
  firstPool,
  record,
}: {
  firstPool: readonly ClawToy[];
  record: number;
}) {
  const {
    claw,
    isBusy,
    keep,
    notice,
    onArchived,
    onPresent,
    onReveal,
    onStart,
    pool,
    refreshPool,
    showOpenPick,
    shown,
    undo,
  } = usePicks(firstPool);
  // The box itself can beat the record during a stream. Picks take projects out
  // of it again, but a record never goes down. 0: it could not be read.
  const [best, setBest] = useState(record);
  if (best > 0 && pool.length > best) {
    setBest(pool.length);
  }

  return (
    <>
      <h1 className="sr-only">The Orc Machine</h1>
      {/* Never higher than the window, so the button is always in view. */}
      <div className="mx-auto w-full sm:max-w-[max(36rem,calc((100dvh-12rem)*1.6))]">
        <ClawMachine
          {...CLAW_DEFAULTS}
          onDone={refreshPool}
          onPresent={onPresent}
          onReveal={onReveal}
          onStart={onStart}
          pool={pool}
          putBack={
            shown
              ? { isBusy, onClick: () => undo(shown, "put_back") }
              : undefined
          }
          record={best}
          ref={claw}
        />
      </div>

      {notice ? (
        <Notice role="alert">
          <p>
            {notice.text}{" "}
            {notice.needsSignIn ? (
              <TextLink href="/login?callbackURL=/orc-machine" prefetch={false}>
                Sign in
              </TextLink>
            ) : null}
          </p>
        </Notice>
      ) : null}

      {shown?.isRecovered ? (
        <Notice title={`Recovered pick: ${shown.pick.project.name}`}>
          <p>
            It was drawn earlier, but not confirmed as shown. Picking the next
            one also keeps it.
          </p>
          <div className="mt-2 flex flex-wrap gap-4">
            <Button busy={isBusy} onClick={() => keep(shown)} size="sm">
              Keep it
            </Button>
            <UndoButtons
              isBusy={isBusy}
              key={shown.pick.id}
              onUndo={(action) => undo(shown, action)}
            />
          </div>
        </Notice>
      ) : null}

      <details className="rounded-[1.25rem] bg-white p-5 shadow-toy sm:px-8">
        <summary className="font-display text-2xl">Machine tools</summary>
        <div className="mt-6 grid gap-8 md:grid-cols-3">
          <section className="flex flex-col items-start gap-3">
            <h2 className="text-2xl">Last pick</h2>
            {shown ? (
              <>
                <p className="[overflow-wrap:anywhere]">
                  {shown.pick.project.name}
                </p>
                <div className="flex flex-wrap gap-4">
                  <UndoButtons
                    isBusy={isBusy}
                    key={`${shown.pick.id}-${shown.isRecovered}`}
                    onUndo={(action) => undo(shown, action)}
                  />
                </div>
              </>
            ) : (
              <p>Nothing to undo.</p>
            )}
          </section>
          <ArchiveStream
            isBusy={isBusy}
            onArchived={onArchived}
            onOpenPick={showOpenPick}
          />
          <RandomNumber />
        </div>
        <p className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
          <TextLink href="/orc-machine/old" prefetch={false}>
            Use the old picker
          </TextLink>
          <TextLink href="/orc-machine/practice">Practice</TextLink>
        </p>
      </details>
    </>
  );
}

function UndoButtons({
  isBusy,
  onUndo,
}: {
  isBusy: boolean;
  onUndo: (action: "discard" | "put_back") => void;
}) {
  const [isSure, setIsSure] = useState(false);

  return (
    <>
      <Button
        busy={isBusy}
        onClick={() => onUndo("put_back")}
        size="sm"
        variant="secondary"
      >
        Put it back
      </Button>
      <Button
        busy={isBusy}
        onClick={() => (isSure ? onUndo("discard") : setIsSure(true))}
        size="sm"
        variant="secondary"
      >
        {isSure ? "Really discard" : "Discard"}
      </Button>
    </>
  );
}
