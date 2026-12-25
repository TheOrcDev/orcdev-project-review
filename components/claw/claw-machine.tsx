"use client";

import {
  type KeyboardEvent,
  type Ref,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { buttonState } from "./button-state";
import styles from "./claw-machine.module.css";
import { FIRST_VIEW, Machine, type MachineSettings } from "./machine";
import still from "./pit/files/base.webp";
import { type PutBack, ResultCard } from "./result-card";
import { INSIDES, type Pace, type Room, type SoundSet } from "./settings";
import type { AskForWinner } from "./show";
import type { ClawToy, ClawWinner } from "./types";

export interface ClawHandle {
  /** Closes the card or takes back RETRY, for example after an undo. */
  close: () => void;
  /**
   * Shows a card at once, for a winner that was picked earlier, or as soon as
   * the picture is there. Then `onPresent` is called, and not `onReveal`.
   */
  present: (winner: ClawWinner) => void;
}

export interface ClawMachineProps {
  /** Stays on screen the whole time, also in full screen. */
  banner?: string;
  /** The card was closed, or the next pick was started from it. */
  onDone?: (winner: ClawWinner) => void;
  /** The card of a winner given to `present` is on screen. */
  onPresent?: (winner: ClawWinner) => void;
  /** The name is on screen. Take the winner out of `pool` now, not earlier. */
  onReveal?: (winner: ClawWinner) => void;
  /**
   * The button was pressed: choose the winner. The claw never chooses. After an
   * error or 8 seconds without an answer the button says RETRY and this is
   * called again, so it must be able to return a pick that was already made.
   * `null` means that nothing is left. The signal ends when the claw gave up on
   * this call: its answer will not be shown.
   */
  onStart: AskForWinner;
  pace?: Pace;
  /** Everything in the box. */
  pool: readonly ClawToy[];
  /** Adds "Put it back" to the card. Close the card once that is saved. */
  putBack?: PutBack;
  /** Most projects ever sent in for one stream. Next to the banner. */
  record?: number;
  ref?: Ref<ClawHandle>;
  /** Cabinet or open pit. Changing it builds the machine again. */
  room: Room;
  /** Length of a long pick. */
  seconds: number;
  sounds: SoundSet;
}

/** Above the picture, so it covers nothing and stays put during a pick. */
function Strip({
  banner,
  record,
}: Pick<ClawMachineProps, "banner" | "record">) {
  return banner || record ? (
    <div className={styles.banner}>
      {banner ? <p>{banner}</p> : null}
      {record ? (
        <p className={styles.record}>
          Record <b>{record}</b>
        </p>
      ) : null}
    </div>
  ) : null;
}

/**
 * The claw machine. It shows a pool, asks `onStart` for the winner, and fetches
 * it. Works without 3D and with reduced motion.
 */
export function ClawMachine({
  banner,
  onDone,
  onPresent,
  onReveal,
  onStart,
  pace = "auto",
  pool,
  putBack,
  record,
  ref,
  room,
  seconds,
  sounds,
}: ClawMachineProps) {
  const [view, setView] = useState(FIRST_VIEW);
  const rootRef = useRef<HTMLElement>(null);
  const pictureRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const machineRef = useRef<Machine | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      close: () => machineRef.current?.dismiss(),
      present: (picked) => machineRef.current?.present(picked),
    }),
    []
  );

  const start = useEffectEvent(onStart);
  const present = useEffectEvent((picked: ClawWinner) => onPresent?.(picked));
  const reveal = useEffectEvent((picked: ClawWinner) => onReveal?.(picked));
  const done = useEffectEvent((picked: ClawWinner) => onDone?.(picked));
  const settings = useEffectEvent(
    (): MachineSettings => ({ pace, pool, seconds, sounds })
  );

  useEffect(() => {
    const root = rootRef.current;
    const picture = pictureRef.current;
    const button = buttonRef.current;
    if (!(root && picture && button)) {
      return;
    }
    const machine = new Machine({ button, picture, root }, room, settings(), {
      onChange: setView,
      onDone: (picked) => done(picked),
      onPresent: (picked) => present(picked),
      onReveal: (picked) => reveal(picked),
      onStart: (signal) => start(signal),
    });
    machineRef.current = machine;
    return () => {
      machine.close();
      machineRef.current = null;
    };
  }, [room]);

  useEffect(() => {
    machineRef.current?.update({ pace, pool, seconds, sounds });
  }, [pace, pool, seconds, sounds]);

  const { isMuted, picture, refusal, state, volume, winner } = view;
  useEffect(() => {
    if (!winner) {
      return;
    }
    machineRef.current?.setCard(cardRef.current);
    return () => {
      machineRef.current?.setCard(null);
      // The focus was on the card, which is gone now.
      if (document.activeElement === document.body) {
        buttonRef.current?.focus({ preventScroll: true });
      }
    };
  }, [winner]);

  const inside = INSIDES[room];
  const { label, mode, word } = buttonState(state, pool.length, inside);
  const isLoading = picture === "loading";
  // A pick that is being put back must not take the next one with it.
  const isUndoing = putBack?.isBusy === true;
  const isOff = mode === "busy" || mode === "empty" || isUndoing;
  let message = "";
  if (isLoading) {
    message = "The claw is waking up…";
  } else if (state === "error") {
    message = refusal || "No answer. Press again: it cannot pick twice.";
  } else if (mode === "empty" && state === "idle") {
    message = `The ${inside} is empty. The claw waits for the first project.`;
  }
  const announcement = winner
    ? `Picked: ${winner.name}. ${winner.description}`
    : message || (state === "running" ? label : "");

  function press() {
    if (!isUndoing) {
      machineRef.current?.press();
    }
  }

  function skip() {
    buttonRef.current?.focus({ preventScroll: true });
    machineRef.current?.skip();
  }

  /** A held key is one press. The click itself comes from the browser. */
  function onButtonKey(event: KeyboardEvent) {
    if (event.key !== " " && event.key !== "Enter") {
      return;
    }
    if (event.type === "keyup") {
      machineRef.current?.buttonUp();
    } else if (event.repeat) {
      event.preventDefault();
    } else {
      machineRef.current?.buttonDown();
    }
  }

  async function toggleFullScreen() {
    try {
      await (document.fullscreenElement
        ? document.exitFullscreen()
        : rootRef.current?.requestFullscreen());
    } catch {
      // Not allowed here. The machine works the same without it.
    }
  }

  return (
    <section
      aria-label="The Orc Machine"
      className={styles.machine}
      data-picture={picture}
      data-room={room}
      data-state={state}
      ref={rootRef}
    >
      <Strip banner={banner} record={record} />
      <div className={styles.picture} ref={pictureRef}>
        {room === "pit" && picture !== "3d" ? (
          <div
            className={styles.still}
            style={{ backgroundImage: `url(${still.src})` }}
          />
        ) : null}
        {picture === "plain" && !winner ? (
          <p className={styles.plain}>
            {pool.length} in the {inside}
          </p>
        ) : null}

        <button
          aria-busy={mode === "busy"}
          aria-disabled={isOff || isLoading}
          aria-label={label}
          className={styles.button}
          data-mode={mode}
          disabled={isLoading}
          onBlur={() => machineRef.current?.hover(false)}
          onClick={press}
          onKeyDown={onButtonKey}
          onKeyUp={onButtonKey}
          onPointerDown={() => machineRef.current?.buttonDown()}
          onPointerEnter={() => machineRef.current?.hover(true)}
          onPointerLeave={() => machineRef.current?.hover(false)}
          ref={buttonRef}
          type="button"
        >
          <span aria-hidden="true" className={styles.word}>
            {word}
          </span>
        </button>

        <div className={styles.controls}>
          <button
            aria-pressed={isMuted}
            className={styles.control}
            onClick={() => machineRef.current?.setMuted(!isMuted)}
            type="button"
          >
            {isMuted ? "Sound off" : "Sound on"}
          </button>
          <input
            aria-label="Volume"
            className={styles.volume}
            max="100"
            min="0"
            onChange={(event) =>
              machineRef.current?.setVolume(event.target.valueAsNumber)
            }
            type="range"
            value={volume}
          />
          <button
            className={`${styles.control} ${styles.fullScreen}`}
            onClick={toggleFullScreen}
            type="button"
          >
            Full screen
          </button>
          {state === "running" ? (
            <button
              className={`${styles.control} ${styles.skip}`}
              onClick={skip}
              type="button"
            >
              Skip
            </button>
          ) : null}
        </div>

        {message ? (
          <p aria-hidden="true" className={styles.message} data-state={state}>
            {message}
          </p>
        ) : null}
        <p className={styles.announcement} role="status">
          {announcement}
        </p>

        {winner ? (
          <ResultCard
            cardRef={cardRef}
            hasNext={pool.length > 0}
            key={winner.id}
            onClose={() => machineRef.current?.dismiss()}
            onNext={press}
            putBack={putBack}
            winner={winner}
          />
        ) : null}
      </div>
    </section>
  );
}
