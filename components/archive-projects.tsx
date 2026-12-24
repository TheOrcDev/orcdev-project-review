"use client";

import { useState, useTransition } from "react";
import { type ArchiveResult, archiveStreamProjects } from "@/server/picks";
import { Button } from "./ui/8bit/button";

interface ArchiveProjectsProps {
  disabled: boolean;
  onArchived: () => void;
  onOpenPick: () => void;
}

type Step = "idle" | "confirm" | "confirm_empty" | "live";

const LABELS: Record<Step, string> = {
  confirm: "Confirm Move",
  confirm_empty: "Empty the Queue",
  idle: "Archive Stream Projects",
  live: "Archive Anyway",
};

function describe(result: ArchiveResult): string {
  switch (result.status) {
    case "archived":
      return result.episode === null
        ? "The queue is empty now. No episode was made."
        : `Episode ${result.episode} archived. Projects: ${result.archived}.`;
    case "empty":
      return "The queue is already empty.";
    case "live":
      return `Episode ${result.episode} is live now. End the stream on the admin page first, or archive anyway. Later picks then go to the next episode.`;
    case "no_picks":
      return `No picked project to archive. Continuing empties the queue without making an episode. Projects in the queue: ${result.queued}.`;
    case "open_pick":
      return "A pick is still open. Keep it, put it back or discard it first.";
    default:
      return result.message;
  }
}

export function ArchiveProjects({
  disabled,
  onArchived,
  onOpenPick,
}: ArchiveProjectsProps) {
  const [step, setStep] = useState<Step>("idle");
  const [message, setMessage] = useState("");
  const [liveEpisode, setLiveEpisode] = useState<number | null>(null);
  const [isArchiving, startArchiving] = useTransition();

  function archive() {
    if (step === "idle") {
      setMessage("");
      setLiveEpisode(null);
      setStep("confirm");
      return;
    }

    startArchiving(async () => {
      try {
        const result = await archiveStreamProjects(
          step === "confirm_empty",
          liveEpisode
        );
        setMessage(describe(result));
        if (result.status === "live") {
          setLiveEpisode(result.episode);
          setStep("live");
          return;
        }
        setStep(result.status === "no_picks" ? "confirm_empty" : "idle");
        if (result.status === "archived") {
          onArchived();
        }
        if (result.status === "open_pick") {
          onOpenPick();
        }
      } catch {
        setMessage(
          "No answer from the server. Check Reviewed Projects before trying again."
        );
        setStep("idle");
      }
    });
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-3">
        <Button
          disabled={disabled || isArchiving}
          onClick={archive}
          type="button"
        >
          {isArchiving ? "Moving Projects..." : LABELS[step]}
        </Button>
        {step === "idle" ? null : (
          <Button
            disabled={isArchiving}
            onClick={() => {
              setMessage("");
              setStep("idle");
            }}
            type="button"
            variant="outline"
          >
            Cancel
          </Button>
        )}
      </div>
      <p className="max-w-md text-center text-xs" role="status">
        {message}
      </p>
    </div>
  );
}
