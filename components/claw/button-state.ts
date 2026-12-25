import type { ShowState } from "./show";

export type ButtonMode = "busy" | "empty" | "error" | "idle";

/** What the big button says and does, for the 3D one and the real one. */
export function buttonState(state: ShowState, count: number, inside: string) {
  if (state === "running") {
    return { label: "Picking a project", mode: "busy", word: "PICK" } as const;
  }
  if (state === "error") {
    return {
      label: "Try the pick again",
      mode: "error",
      word: "RETRY",
    } as const;
  }
  if (count === 0) {
    return {
      label: `The ${inside} is empty`,
      mode: "empty",
      word: "EMPTY",
    } as const;
  }
  return state === "reveal"
    ? ({ label: "Pick the next project", mode: "idle", word: "NEXT" } as const)
    : ({ label: "Pick a project", mode: "idle", word: "PICK" } as const);
}
