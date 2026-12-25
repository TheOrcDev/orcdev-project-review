"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getOpenPick,
  markRevealed,
  type Pick,
  startPick,
  voidPick,
} from "@/server/picks";
import { ArchiveProjects } from "./archive-projects";
import { ProjectCard } from "./project-card";
import { Button } from "./ui/8bit/button";

const DELAY = 500;
const SLOW_AFTER = 8000;
const MAX_RETRY_DELAY = 15_000;

interface PickProjectProps {
  showReviewArchiveAction?: boolean;
}

interface Card {
  pick: Pick;
  /** Drawn earlier but never confirmed as shown, for example after a reload. */
  recovered: boolean;
}

interface Notice {
  signIn?: boolean;
  text: string;
}

const NO_ANSWER: Notice = {
  text: "No answer from the server. Try again.",
};

function toNotice(failure: { message: string; status: string }): Notice {
  return {
    signIn: failure.status === "unauthorized",
    text: failure.message,
  };
}

/** Closes the pick and keeps trying until that is saved. */
function useSaveReveal(
  card: Card | null,
  onRefused: (result: { message: string; status: string }) => void
) {
  const id = card && !card.recovered ? card.pick.id : null;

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
      if (result?.status === "unauthorized" || result?.status === "gone") {
        onRefused(result);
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
  }, [id, onRefused]);
}

export function PickProject({
  showReviewArchiveAction = false,
}: PickProjectProps) {
  const [card, setCard] = useState<Card | null>(null);
  const [rolling, setRolling] = useState<{
    names: string[];
    pick: Pick;
  } | null>(null);
  const [rollingName, setRollingName] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRetry, setIsRetry] = useState(false);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // Kept after a lost answer, so trying again returns the same pick.
  const requestId = useRef<string | null>(null);
  const isPicking = isAsking || rolling !== null;
  const isBusy = isPicking || isSaving;
  // A pick stays hidden until its animation is over.
  const shown = rolling ? null : card;

  /** The card changes, so nothing meant for the last one may stay behind. */
  const showCard = useCallback((next: Card | null) => {
    requestId.current = null;
    setIsRetry(false);
    setIsConfirmingDiscard(false);
    setCard(next);
  }, []);

  const showRefusal = useCallback(
    (result: { message: string; status: string }) => {
      setNotice(toNotice(result));
      if (result.status === "gone") {
        showCard(null);
      }
    },
    [showCard]
  );

  useSaveReveal(card, showRefusal);

  const showOpenPick = useCallback(async () => {
    try {
      const pick = await getOpenPick();
      if (pick) {
        showCard({ pick, recovered: true });
      }
    } catch {
      setNotice({ text: "Could not check for an open pick. Reload the page." });
    }
  }, [showCard]);

  useEffect(() => {
    showOpenPick();
  }, [showOpenPick]);

  useEffect(() => {
    if (!rolling) {
      return;
    }
    const timers = rolling.names.map((name, index) =>
      setTimeout(() => setRollingName(name), DELAY * (index + 1))
    );
    timers.push(
      setTimeout(
        () => {
          showCard({ pick: rolling.pick, recovered: false });
          setRolling(null);
          setRollingName("");
        },
        DELAY * (rolling.names.length + 1)
      )
    );
    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  }, [rolling, showCard]);

  async function pickProject() {
    setIsAsking(true);
    setIsConfirmingDiscard(false);
    setNotice(null);
    requestId.current ??= crypto.randomUUID();
    const slow = setTimeout(
      () => setNotice({ text: "Still waiting for the server..." }),
      SLOW_AFTER
    );

    try {
      const result = await startPick(requestId.current, card?.pick.id ?? null);
      if (result.status === "error" || result.status === "unauthorized") {
        // No answer about the pick yet. A new request could draw a second one.
        setIsRetry(true);
        setNotice(toNotice(result));
        return;
      }
      requestId.current = null;
      setIsRetry(false);
      setNotice(null);

      if (result.status === "picked" && result.recovered) {
        showCard({ pick: result.pick, recovered: true });
      } else if (result.status === "picked") {
        showCard(null);
        setRolling({ names: result.previews, pick: result.pick });
      } else if (result.status === "empty") {
        showCard(null);
        setNotice({ text: "No projects left in the queue." });
      } else {
        setNotice(toNotice(result));
      }
    } catch {
      setIsRetry(true);
      setNotice({
        text: "No answer from the server. Retry gets the same pick, never a second one.",
      });
    } finally {
      clearTimeout(slow);
      setIsAsking(false);
    }
  }

  async function keepPick(pick: Pick) {
    setIsSaving(true);
    const result = await markRevealed(pick.id).catch(() => null);
    setIsSaving(false);
    if (result?.status === "saved") {
      setNotice(null);
      showCard({ pick, recovered: false });
    } else if (result) {
      showRefusal(result);
    } else {
      setNotice(NO_ANSWER);
    }
  }

  async function undoPick(pick: Pick, action: "discard" | "put_back") {
    setIsSaving(true);
    const result = await voidPick(pick.id, action).catch(() => null);
    setIsSaving(false);
    setIsConfirmingDiscard(false);
    if (result?.status === "voided") {
      showCard(null);
      setNotice({
        text:
          action === "discard"
            ? "Discarded. It will not come back or be archived."
            : "Put back in the queue.",
      });
    } else if (result) {
      showRefusal(result);
    } else {
      setNotice(NO_ANSWER);
    }
  }

  return (
    <div className="flex flex-col items-center justify-center gap-6">
      <h1 className="text-center font-bold text-2xl">The Orc Machine</h1>

      <p aria-live="polite" className="sr-only" role="status">
        {isPicking ? "Picking a project" : ""}
        {shown ? `Picked: ${shown.pick.project.name}` : ""}
      </p>

      <div className="flex flex-wrap justify-center gap-6">
        <Button
          aria-busy={isPicking}
          disabled={isBusy}
          onClick={pickProject}
          type="button"
        >
          {isPicking ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Picking...
            </>
          ) : null}
          {!isPicking && (isRetry ? "Retry" : "Pick a Project")}
        </Button>
        {showReviewArchiveAction ? (
          <ArchiveProjects
            disabled={isBusy}
            onArchived={() => showCard(null)}
            onOpenPick={showOpenPick}
          />
        ) : null}
      </div>

      {notice ? (
        <p className="max-w-md text-center text-xs" role="alert">
          {notice.text}{" "}
          {notice.signIn ? (
            <Link
              className="underline"
              href="/login?callbackURL=/orc-machine"
              prefetch={false}
            >
              Sign in
            </Link>
          ) : null}
        </p>
      ) : null}

      {rollingName ? (
        <h2 className="text-center font-bold text-2xl">{rollingName}</h2>
      ) : null}

      {shown ? (
        <div className="flex w-full flex-col items-center gap-4">
          {shown.recovered ? (
            <p className="max-w-md text-center text-xs">
              Recovered pick: it was drawn earlier, but not confirmed as shown.
            </p>
          ) : null}
          <ProjectCard key={shown.pick.id} project={shown.pick.project} />
          <div className="flex flex-wrap justify-center gap-3">
            {shown.recovered ? (
              <Button
                disabled={isBusy}
                onClick={() => keepPick(shown.pick)}
                type="button"
              >
                Keep It
              </Button>
            ) : null}
            <Button
              disabled={isBusy}
              onClick={() => undoPick(shown.pick, "put_back")}
              type="button"
              variant="outline"
            >
              Put It Back
            </Button>
            <Button
              disabled={isBusy}
              onClick={() =>
                isConfirmingDiscard
                  ? undoPick(shown.pick, "discard")
                  : setIsConfirmingDiscard(true)
              }
              type="button"
              variant="outline"
            >
              {isConfirmingDiscard ? "Confirm Discard" : "Discard"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
