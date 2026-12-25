"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import styles from "./claw-machine.module.css";
import type { ClawWinner } from "./types";

function nameSize(name: string) {
  const letters = [...name].length;
  if (letters <= 14) {
    return "large";
  }
  return letters <= 30 ? "medium" : "small";
}

/** Takes the pick back from the card itself: in full screen it is all there is. */
export interface PutBack {
  isBusy: boolean;
  onClick: () => void;
}

interface ResultCardProps {
  cardRef: RefObject<HTMLElement | null>;
  hasNext: boolean;
  onClose: () => void;
  onNext: () => void;
  putBack?: PutBack;
  winner: ClawWinner;
}

/** The picked project on a printed toy card. */
export function ResultCard({
  cardRef,
  hasNext,
  onClose,
  onNext,
  putBack,
  winner,
}: ResultCardProps) {
  const [copyLabel, setCopyLabel] = useState("Copy link");
  const nameRef = useRef<HTMLHeadingElement>(null);
  const { description, links, name, note } = winner;

  // To the name, not to a button: a screen reader says it, and a stray key
  // cannot start another pick.
  useEffect(() => {
    nameRef.current?.focus({ preventScroll: true });
  }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(links[0].href);
      setCopyLabel("Copied");
    } catch {
      setCopyLabel("Copying is blocked here");
    }
  }

  return (
    <section aria-label="Picked project" className={styles.card} ref={cardRef}>
      <button
        aria-label="Close the card"
        className={styles.close}
        onClick={onClose}
        type="button"
      >
        ✕
      </button>
      <h2
        className={styles.name}
        data-size={nameSize(name)}
        ref={nameRef}
        tabIndex={-1}
      >
        {name}
      </h2>
      <p className={styles.description}>{description}</p>
      <p className={styles.links}>
        {links.map(({ href, label }) => (
          <a href={href} key={href} rel="noopener noreferrer" target="_blank">
            {label}
          </a>
        ))}
      </p>
      {note ? <p className={styles.note}>{note}</p> : null}
      <p className={styles.actions}>
        {links.length > 0 ? (
          <button
            className={`${styles.copy} ${styles.copyLink}`}
            onClick={copyLink}
            type="button"
          >
            {copyLabel}
          </button>
        ) : null}
        {putBack ? (
          <button
            aria-disabled={putBack.isBusy}
            className={styles.copy}
            onClick={putBack.isBusy ? undefined : putBack.onClick}
            type="button"
          >
            Put it back
          </button>
        ) : null}
        {hasNext ? (
          <button
            aria-disabled={putBack?.isBusy}
            className={styles.next}
            onClick={onNext}
            type="button"
          >
            Pick the next one
          </button>
        ) : null}
      </p>
    </section>
  );
}
