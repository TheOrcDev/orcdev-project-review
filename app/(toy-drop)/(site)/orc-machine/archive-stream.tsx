import { useState, useTransition } from "react";
import { Button } from "@/components/toy-drop/button";
import { type ArchiveResult, archiveStreamProjects } from "@/server/picks";

type Step = "confirm" | "confirm_empty" | "idle";

const LABELS: Record<Step, string> = {
  confirm: "Yes, archive",
  confirm_empty: "Empty the box",
  idle: "Archive this stream",
};

function describe(result: ArchiveResult): string {
  switch (result.status) {
    case "archived":
      return result.episode === null
        ? "The box is empty now. No episode was made."
        : `Episode ${result.episode} is archived. Projects: ${result.archived}.`;
    case "empty":
      return "The box is already empty.";
    case "no_picks":
      return `Nothing was picked. Continuing empties the box without making an episode. Projects in the box: ${result.queued}.`;
    case "open_pick":
      return "A pick is still open. Keep it, put it back or discard it first.";
    default:
      return result.message;
  }
}

interface ArchiveStreamProps {
  isBusy: boolean;
  onArchived: () => void;
  onOpenPick: () => void;
}

/** Moves the picked projects to a new episode and empties the box. */
export function ArchiveStream({
  isBusy,
  onArchived,
  onOpenPick,
}: ArchiveStreamProps) {
  const [step, setStep] = useState<Step>("idle");
  const [message, setMessage] = useState("");
  const [isArchiving, startArchiving] = useTransition();

  function archive() {
    if (step === "idle") {
      setMessage(
        "End the stream first. This makes an episode of the picked projects and empties the box. It cannot be undone."
      );
      setStep("confirm");
      return;
    }

    startArchiving(async () => {
      try {
        const result = await archiveStreamProjects(step === "confirm_empty");
        setMessage(describe(result));
        setStep(result.status === "no_picks" ? "confirm_empty" : "idle");
        if (result.status === "archived") {
          onArchived();
        }
        if (result.status === "open_pick") {
          onOpenPick();
        }
      } catch {
        setMessage(
          "No answer from the server. Look at the episodes before trying again."
        );
        setStep("idle");
      }
    });
  }

  function cancel() {
    setMessage("");
    setStep("idle");
  }

  return (
    <section className="flex flex-col items-start gap-3">
      <h2 className="text-2xl">After the stream</h2>
      <p role="status">{message}</p>
      <div className="flex flex-wrap gap-4">
        <Button
          busy={isBusy || isArchiving}
          onClick={archive}
          size="sm"
          variant={step === "idle" ? "secondary" : "primary"}
        >
          {LABELS[step]}
        </Button>
        {step === "idle" ? null : (
          <Button
            busy={isArchiving}
            onClick={cancel}
            size="sm"
            variant="secondary"
          >
            Cancel
          </Button>
        )}
      </div>
    </section>
  );
}
