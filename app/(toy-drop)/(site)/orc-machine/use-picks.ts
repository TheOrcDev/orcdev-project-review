import { useCallback, useEffect, useRef, useState } from "react";
import type { ClawHandle } from "@/components/claw/claw-machine";
import {
  type ClawToy,
  type ClawWinner,
  Refusal,
} from "@/components/claw/types";
import {
  getOpenPick,
  getPool,
  markRevealed,
  type Pick,
  startPick,
  voidPick,
} from "@/server/picks";

const MAX_RETRY_DELAY = 15_000;
const PROTOCOL_RE = /^https?:\/\//i;

export interface ShownPick {
  /** Drawn earlier but never confirmed as shown, for example after a reload. */
  isRecovered: boolean;
  pick: Pick;
}

export interface PickNotice {
  needsSignIn?: boolean;
  text: string;
}

const NO_ANSWER: PickNotice = { text: "No answer from the server. Try again." };

const toNotice = (failure: { message: string; status: string }) => ({
  needsSignIn: failure.status === "unauthorized",
  text: failure.message,
});

function toWinner(pick: Pick): ClawWinner {
  const { description, githubRepoUrl, id, name, xHandle } = pick.project;
  const repo = githubRepoUrl.replace(PROTOCOL_RE, "");
  const links = [{ href: `https://${repo}`, label: repo }];
  if (xHandle) {
    links.push({
      href: `https://x.com/${encodeURIComponent(xHandle)}`,
      label: `@${xHandle}`,
    });
  }
  return { description, id, links, name, note: `1 of ${pick.poolSize}` };
}

/** Tells the server that the card was shown, until that is saved. */
function useSaveReveal(
  shown: ShownPick | null,
  onNotice: (notice: PickNotice) => void,
  onGone: () => void
) {
  const id = shown && !shown.isRecovered ? shown.pick.id : null;

  useEffect(() => {
    if (!id) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isActive = true;

    async function save(pickId: string, retryDelay: number) {
      const result = await markRevealed(pickId).catch(() => null);
      if (!isActive || result?.status === "saved") {
        return;
      }
      if (result?.status === "gone") {
        onGone();
      }
      if (result?.status === "gone" || result?.status === "unauthorized") {
        onNotice(toNotice(result));
        return;
      }
      timer = setTimeout(
        () => save(pickId, Math.min(retryDelay * 2, MAX_RETRY_DELAY)),
        retryDelay
      );
    }

    save(id, 1000);
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [id, onGone, onNotice]);
}

/** Real picks for the claw. The server draws, and it never draws twice. */
export function usePicks(firstPool: readonly ClawToy[]) {
  const claw = useRef<ClawHandle | null>(null);
  const [pool, setPool] = useState(firstPool);
  const [shown, setShown] = useState<ShownPick | null>(null);
  const [notice, setNotice] = useState<PickNotice | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  // Kept after a lost answer, so trying again returns the same pick.
  const requestId = useRef<string | null>(null);
  /** Drawn, but its card is not on screen yet. */
  const coming = useRef<ShownPick | null>(null);
  /** Found after a reload. Its name waits until the claw shows the card. */
  const recovered = useRef<ShownPick | null>(null);

  /** New projects drop in. Not during a pick: its toy must stay in the box. */
  const refreshPool = useCallback(async () => {
    const next = await getPool().catch(() => null);
    if (next && !coming.current) {
      // A full box that is suddenly empty can also mean "signed out". Pressing
      // the button tells which one it is.
      setPool((now) => (next.length === 0 && now.length > 1 ? now : next));
    }
  }, []);

  const showOpenPick = useCallback(async () => {
    try {
      const pick = await getOpenPick();
      if (pick && !coming.current) {
        recovered.current = { isRecovered: true, pick };
        requestId.current = null;
        claw.current?.present(toWinner(pick));
      }
    } catch {
      setNotice({ text: "Could not check for an open pick. Reload the page." });
    }
  }, []);

  /** After an undo. A forgotten request cannot bring the pick back. */
  const takeCardAway = useCallback(() => {
    setShown(null);
    recovered.current = null;
    requestId.current = null;
    claw.current?.close();
    refreshPool();
  }, [refreshPool]);

  useSaveReveal(shown, setNotice, takeCardAway);

  useEffect(() => {
    showOpenPick();
    refreshPool();
    window.addEventListener("focus", refreshPool);
    return () => window.removeEventListener("focus", refreshPool);
  }, [refreshPool, showOpenPick]);

  async function onStart(signal: AbortSignal): Promise<ClawWinner | null> {
    setIsPicking(true);
    setNotice(null);
    // Also after an error, too long a wait, or leaving the page halfway.
    signal.addEventListener("abort", () => {
      coming.current = null;
      setIsPicking(false);
    });
    requestId.current ??= crypto.randomUUID();
    const result = await startPick(requestId.current, shown?.pick.id ?? null);

    if (signal.aborted) {
      // Too late. The next press asks for the same pick again.
      return null;
    }
    if (result.status === "picked") {
      coming.current = { isRecovered: result.recovered, pick: result.pick };
      return toWinner(result.pick);
    }
    if (result.status !== "error" && result.status !== "unauthorized") {
      // Those two say nothing about the pick: a new request could draw another.
      requestId.current = null;
    }
    if (result.status === "empty") {
      setIsPicking(false);
      setShown(null);
      setPool([]);
      return null;
    }
    if (result.status === "unauthorized") {
      setNotice(toNotice(result));
    }
    throw new Refusal(result.message);
  }

  /** It replaces any other card, or an undo would hit the wrong project. */
  function onPresent() {
    setShown(recovered.current);
    recovered.current = null;
  }

  function onReveal(winner: ClawWinner) {
    setShown(coming.current);
    setIsPicking(false);
    setPool((toys) => toys.filter(({ id }) => id !== winner.id));
    requestId.current = null;
    coming.current = null;
  }

  async function keep({ pick }: ShownPick) {
    setIsSaving(true);
    const result = await markRevealed(pick.id).catch(() => null);
    setIsSaving(false);
    if (result?.status === "saved") {
      setNotice(null);
      setShown({ isRecovered: false, pick });
      return;
    }
    if (result?.status === "gone") {
      takeCardAway();
    }
    setNotice(result ? toNotice(result) : NO_ANSWER);
  }

  async function undo({ pick }: ShownPick, action: "discard" | "put_back") {
    setIsSaving(true);
    const result = await voidPick(pick.id, action).catch(() => null);
    setIsSaving(false);
    if (result?.status === "gone" || result?.status === "voided") {
      takeCardAway();
    }
    if (result?.status !== "voided") {
      setNotice(result ? toNotice(result) : NO_ANSWER);
      return;
    }
    setNotice({
      text:
        action === "discard"
          ? `${pick.project.name} is discarded. It will not come back or be archived.`
          : `${pick.project.name} is back in the box.`,
    });
  }

  function onArchived() {
    setPool([]);
    takeCardAway();
  }

  return {
    claw,
    isBusy: isPicking || isSaving,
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
  };
}
