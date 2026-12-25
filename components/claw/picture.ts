/** What the machine needs from a 3D picture. There is one for each room. */
import type { ButtonMode } from "./button-state";
import type { Show } from "./show";
import type { ClawToy, ClawWinner } from "./types";

export interface Fonts {
  display: string;
  text: string;
}

export interface PictureOptions {
  fonts: Fonts;
  /** For phones: fewer pixels and toys. */
  isLite: boolean;
  toys: readonly ClawToy[];
}

export interface Picture {
  /** What people do with the button. */
  readonly button: { isHovered: boolean; isPressed: boolean };
  /** Where the button is on the page, so a real one can lie over it. */
  buttonBox: () => {
    height: number;
    left: number;
    top: number;
    width: number;
  };
  /** Jumps to the next camera position instead of moving there. */
  cutCamera: () => void;
  /** Frees the 3D context. A leftover one freezes the page when cleaned up. */
  dispose: () => void;
  /** The card is closed: back to the machine. */
  finish: () => void;
  frame: (delta: number, show: Show, isCalm: boolean) => void;
  /** Nothing moves, apart from the claw's breathing. */
  readonly isResting: boolean;
  /** Returns false when nothing is left to save. */
  lowerQuality: () => boolean;
  /** Toys that hit each other. The sound sets the knock back to 0. */
  readonly pile: { knock: number; radius: number };
  redrawText: () => void;
  resize: (width: number, height: number) => void;
  /** Returns false when the picture is at its best already. */
  restoreQuality: () => boolean;
  /** The card may be read now, so the name may be on the toy as well. */
  reveal: (isCalm: boolean, winner: ClawWinner) => void;
  setButton: (mode: ButtonMode, word: string) => void;
  setCounter: (big: string, small: string) => void;
  /** How much of the picture above the card is free, from 0 to 1. */
  setFree: (share: number) => void;
  /** Only now does the picture learn which toy to fetch. */
  setWinner: (id: string) => void;
  /** Of the claw, for the sound of its motor. */
  readonly speed: number;
  /** Between picks: the pool has changed. */
  sync: (toys: readonly ClawToy[]) => void;
}

/** Throws or rejects when 3D is not available. */
export type OpenPicture = (
  canvas: HTMLCanvasElement,
  options: PictureOptions
) => Picture | Promise<Picture>;
