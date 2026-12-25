"use client";

import { useState } from "react";
import { ClawMachine } from "@/components/claw/claw-machine";
import { CLAW_DEFAULTS } from "@/components/claw/settings";
import type { ClawToy } from "@/components/claw/types";
import { Button } from "@/components/toy-drop/button";
import { Notice } from "@/components/toy-drop/notice";
import { TextLink } from "@/components/toy-drop/text-link";
import { ArchiveStream } from "./archive-stream";
import type { HordeControls } from "./horde-controls";
import { HordeWord } from "./horde-word";
import { RandomNumber } from "./random-number";
import { usePicks } from "./use-picks";

/** The claw with real picks, and a closed drawer with everything else. */
export function OrcMachine({
  firstHorde,
  firstPool,
}: {
  firstHorde: HordeControls | null;
  firstPool: readonly ClawToy[];
}) {
  const {
    claw,
    horde,
    isBusy,
    isPicking,
    keep,
    nextKind,
    notice,
    onArchived,
    onReveal,
    onStart,
    pool,
    refreshHorde,
    refreshPool,
    setNextKind,
    showOpenPick,
    shown,
    undo,
  } = usePicks(firstPool, firstHorde);
  // Not while the claw moves: the drawer must not know more than the stream.
  const isHordeDone = Boolean(horde?.isDrawn) && !isPicking;
  let hordeLabel = "Make the next pick the Horde pick";
  if (isHordeDone) {
    hordeLabel = "Horde pick done";
  } else if (nextKind === "horde") {
    hordeLabel = "Make it a normal pick";
  }

  return (
    <>
      <h1 className="sr-only">The Orc Machine</h1>
      {/* Never higher than the window, so the button is always in view. */}
      <div className="mx-auto w-full sm:max-w-[max(36rem,calc((100dvh-9rem)*1.6))]">
        <ClawMachine
          {...CLAW_DEFAULTS}
          onDone={refreshPool}
          onReveal={onReveal}
          onStart={onStart}
          pool={pool}
          putBack={
            shown
              ? { isBusy, onClick: () => undo(shown, "put_back") }
              : undefined
          }
          ref={claw}
        />
      </div>

      {nextKind === "horde" ? (
        <Notice role="status" title="The next pick is the Horde pick.">
          <p>Only projects of makers who joined in can come up.</p>
        </Notice>
      ) : null}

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
          <section className="flex flex-col items-start gap-3">
            <h2 className="text-2xl">Horde pick</h2>
            <p>
              One pick per stream, only from makers who joined in. It also
              closes the word.
            </p>
            <Button
              aria-pressed={nextKind === "horde"}
              busy={isBusy}
              disabled={isHordeDone}
              onClick={() =>
                setNextKind(nextKind === "horde" ? "main" : "horde")
              }
              size="sm"
              variant="secondary"
            >
              {hordeLabel}
            </Button>
          </section>
          {horde ? (
            <HordeWord
              {...horde}
              isPicking={isPicking}
              onChange={refreshHorde}
            />
          ) : null}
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
