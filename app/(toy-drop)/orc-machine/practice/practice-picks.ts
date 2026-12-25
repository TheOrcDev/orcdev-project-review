"use client";

import { useRef, useState } from "react";
import type { ClawWinner } from "@/components/claw/types";
import { randomIndex } from "@/lib/random-index";

export const ANSWERS = ["works", "slow", "fails", "lost"] as const;
/** What the pretend server does with the next press. */
export type Answer = (typeof ANSWERS)[number];

const FIRST_WORDS =
  "moss ember tin gravel lantern otter copper fable thistle marrow pebble anvil juniper cinder bramble kettle walnut harbor quill sprocket".split(
    " "
  );
const LAST_WORDS =
  "router ledger forge query deck pilot notes sync board lint cache studio mail graph shell clock".split(
    " "
  );
const DESCRIPTIONS = [
  "A tiny tool that turns messy logs into a timeline you can actually read.",
  "Local-first notes with keyboard shortcuts for everything.",
  "Type-safe forms without the ceremony. Works with server actions.",
  "Self-hosted dashboards for people who only want three numbers.",
  "A terminal file manager that feels like a game inventory.",
];
/** Names that are hard to lay out. People may submit any name. */
const HARD_NAMES = [
  "the-extremely-long-named-monorepo-starter-kit-for-realtime-collaborative-spreadsheets",
  "pneumonoultramicroscopicsilicovolcanoconfigurator",
  "Öl & Käse 日本語 🧀",
  "q",
];
const HARD_NAMES_START = 4;

/** Made-up projects. The links go nowhere, so nobody's repo is shown. */
function makeProject(index: number, hasHardNames: boolean): ClawWinner {
  const first = FIRST_WORDS[(index * 7) % FIRST_WORDS.length];
  const round = Math.floor(index / 80);
  const last = LAST_WORDS[(index * 5 + round) % LAST_WORDS.length];
  const plain = `${first}-${last}${round ? `-${round + 1}` : ""}`;
  const hard = hasHardNames ? HARD_NAMES[index - HARD_NAMES_START] : undefined;
  const repo = `made-up/${plain}`;
  return {
    description: DESCRIPTIONS[index % DESCRIPTIONS.length],
    id: `practice-${index}`,
    links: [{ href: `https://example.com/${repo}`, label: repo }],
    name: hard ?? plain,
  };
}

function draw(pool: readonly ClawWinner[]): ClawWinner {
  const winner = pool[randomIndex(pool.length)];
  return { ...winner, note: `1 of ${pool.length} · practice pick` };
}

const wait = (milliseconds: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

/** Pretends to be the server. Lives in this tab only, and forgets on reload. */
export function usePracticePicks(size: number, answer: Answer) {
  const [pool, setPool] = useState(() =>
    Array.from({ length: size }, (_, i) =>
      makeProject(i, size > HARD_NAMES.length + HARD_NAMES_START)
    )
  );
  const [added, setAdded] = useState(0);
  /** Chosen, but not shown yet. The next press gets this one again. */
  const openPick = useRef<ClawWinner | null>(null);
  const isRetry = useRef(false);

  async function onStart(signal: AbortSignal): Promise<ClawWinner | null> {
    const goesWrong = !isRetry.current;
    isRetry.current = goesWrong && (answer === "fails" || answer === "lost");
    await wait(answer === "slow" ? 4000 : 160);
    if (goesWrong && answer === "fails") {
      throw new Error("Practice: no connection");
    }
    if (signal.aborted) {
      // Nobody waits for this one any more.
      return null;
    }
    openPick.current ??= draw(pool);
    if (goesWrong && answer === "lost") {
      throw new Error("Practice: the answer was lost");
    }
    return openPick.current;
  }

  function onReveal(winner: ClawWinner) {
    openPick.current = null;
    setPool((projects) => projects.filter(({ id }) => id !== winner.id));
  }

  function addProject() {
    setAdded(added + 1);
    setPool((projects) => [...projects, makeProject(size + added, false)]);
  }

  return { addProject, onReveal, onStart, pool };
}
