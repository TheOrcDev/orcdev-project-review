/** The order and timing of a pick. Knows nothing about graphics or sound. */
import { type ClawWinner, Refusal } from "./types";

/** The signal ends when the claw stops waiting for this pick. */
export type AskForWinner = (signal: AbortSignal) => Promise<ClawWinner | null>;

export type Beat =
  | "arrive"
  | "carry"
  | "drop"
  | "grab"
  | "lift"
  | "open"
  | "press"
  | "release"
  | "settle"
  | "spotlight"
  | "travel"
  | "wake";

type Cut = readonly (readonly [beat: Beat, seconds: number])[];

const LONG: Cut = [
  ["press", 0.35],
  ["wake", 0.8],
  ["travel", 2.6],
  ["settle", 0.5],
  ["drop", 1.25],
  ["grab", 0.7],
  ["lift", 2.5],
  ["carry", 1.4],
  ["release", 0.9],
  ["arrive", 0.7],
  ["open", 0.5],
];

export const SHORT_CUT: Cut = [
  ["press", 0.2],
  ["wake", 0.25],
  ["travel", 0.9],
  ["settle", 0.15],
  ["drop", 0.6],
  ["grab", 0.35],
  ["lift", 0.9],
  ["carry", 0.6],
  ["release", 0.45],
  ["arrive", 0.35],
  ["open", 0.25],
];

/** Reduced motion: the chosen toy lights up where it lies, then the card. */
export const CALM_CUT: Cut = [
  ["press", 0.15],
  ["spotlight", 0.6],
  ["open", 0.25],
];

/** Beats that feel wrong when stretched. The others fill the time. */
const FIXED: readonly Beat[] = ["press", "grab", "release", "arrive", "open"];

const lengthOf = (cut: Cut) =>
  cut.reduce((sum, [, seconds]) => sum + seconds, 0);

export function longCut(seconds: number): Cut {
  const fixed = lengthOf(LONG.filter(([beat]) => FIXED.includes(beat)));
  const stretch = (seconds - fixed) / (lengthOf(LONG) - fixed);
  return LONG.map(([beat, time]) => [
    beat,
    FIXED.includes(beat) ? time : time * stretch,
  ]);
}

const ANSWER_TIMEOUT_MS = 8000;
/** A second click right after the reveal was meant for the last pick. */
const DOUBLE_CLICK_MS = 1000;

export type ShowState = "error" | "idle" | "reveal" | "running";

export type ShowEvent =
  | { beat: Beat; seconds: number; type: "beat" }
  | { skipped: boolean; type: "reveal"; winner: ClawWinner }
  | { type: "done" | "present"; winner: ClawWinner }
  | { type: "empty" | "error" | "skip" | "state" };

function withTimeout<T>(answer: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("No answer")),
      ANSWER_TIMEOUT_MS
    );
    answer.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export class Show {
  beat: Beat | null = null;
  /** The claw is awake, but may not set off before there is a winner. */
  isWaiting: boolean;
  /** Why the last press gave no pick. Empty when there was no answer at all. */
  refusal: string;
  seconds: number;
  state: ShowState = "idle";
  winner: ClawWinner | null = null;

  readonly #askForWinner: AskForWinner;
  #cut: Cut = [];
  readonly #emit: (event: ShowEvent) => void;
  #index = 0;
  #isSkipping: boolean;
  #pick = new AbortController();
  #shownAt = 0;
  #time = 0;

  constructor(askForWinner: AskForWinner, emit: (event: ShowEvent) => void) {
    this.isWaiting = false;
    this.refusal = "";
    this.seconds = 0;
    this.#isSkipping = false;
    this.#askForWinner = askForWinner;
    this.#emit = emit;
  }

  /** How far the current beat is, from 0 to 1. */
  get progress() {
    return this.seconds ? Math.min(1, this.#time / this.seconds) : 1;
  }

  get canPress() {
    return this.state !== "running";
  }

  /** Returns false when the press does not count. */
  press(cut: Cut): boolean {
    if (!this.canPress) {
      return false;
    }
    if (this.state === "reveal") {
      if (performance.now() - this.#shownAt < DOUBLE_CLICK_MS) {
        return false;
      }
      this.dismiss();
    }
    this.winner = null;
    this.refusal = "";
    this.#isSkipping = false;
    this.#cut = cut;
    this.#pick = new AbortController();
    this.#setState("running");
    this.#enter(0, 0);
    this.#ask(this.#pick);
    return true;
  }

  skip() {
    if (this.state !== "running") {
      return;
    }
    this.#isSkipping = true;
    this.#emit({ type: "skip" });
    this.#revealWhenKnown();
  }

  dismiss() {
    const { winner } = this;
    if (this.state === "error") {
      this.#setState("idle");
      this.#emit({ type: "empty" });
    }
    if (this.state !== "reveal" || !winner) {
      return;
    }
    this.winner = null;
    this.#setState("idle");
    this.#emit({ type: "done", winner });
  }

  /** Shows a card without a pick, for a winner that was drawn earlier. */
  present(winner: ClawWinner) {
    if (this.state === "running") {
      return;
    }
    this.dismiss();
    this.winner = winner;
    this.#shownAt = performance.now();
    this.#setState("reveal");
    this.#emit({ type: "present", winner });
  }

  /** Ignores an answer that is still on its way. */
  stop() {
    this.#pick.abort();
  }

  /** At most one new beat per call, so slow frames never skip or stack one. */
  update(delta: number) {
    if (this.state !== "running") {
      return;
    }
    this.#time += delta;
    if (this.#time < this.seconds) {
      return;
    }
    const next = this.#cut[this.#index + 1]?.[0];
    if ((next === "travel" || next === "spotlight") && !this.winner) {
      this.#time = this.seconds;
      this.isWaiting = true;
    } else if (next) {
      const left = this.isWaiting ? 0 : this.#time - this.seconds;
      this.#enter(this.#index + 1, left);
    } else {
      this.#revealWhenKnown();
    }
  }

  async #ask(pick: AbortController) {
    try {
      const winner = await withTimeout(this.#askForWinner(pick.signal));
      if (pick.signal.aborted) {
        return;
      }
      if (!winner) {
        this.beat = null;
        this.#setState("idle");
        this.#emit({ type: "empty" });
        return;
      }
      this.winner = winner;
      if (this.#isSkipping) {
        this.#revealWhenKnown();
      }
    } catch (error) {
      if (!pick.signal.aborted) {
        pick.abort();
        this.refusal = error instanceof Refusal ? error.message : "";
        this.beat = null;
        this.#setState("error");
        this.#emit({ type: "error" });
      }
    }
  }

  #enter(index: number, time: number) {
    const [beat, seconds] = this.#cut[index];
    this.#index = index;
    this.#time = time;
    this.beat = beat;
    this.seconds = seconds;
    this.isWaiting = false;
    this.#emit({ beat, seconds, type: "beat" });
  }

  #revealWhenKnown() {
    if (!this.winner) {
      return;
    }
    this.beat = null;
    this.#shownAt = performance.now();
    this.#setState("reveal");
    this.#emit({
      skipped: this.#isSkipping,
      type: "reveal",
      winner: this.winner,
    });
  }

  #setState(state: ShowState) {
    this.state = state;
    this.#emit({ type: "state" });
  }
}
