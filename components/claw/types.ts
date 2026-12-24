/** Anything in the box. The claw never shows a name before the reveal. */
export interface ClawToy {
  id: string;
}

export interface ClawWinner extends ClawToy {
  description: string;
  /** The first one is what "Copy link" copies. */
  links: readonly { href: string; label: string }[];
  name: string;
  /** Small print on the card, for example "1 of 60". */
  note?: string;
}

/** Throw this from `onStart` to say why there is no pick, instead of "No answer". */
export class Refusal extends Error {}
