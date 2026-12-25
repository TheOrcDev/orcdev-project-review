import { useState, useTransition } from "react";
import { Button } from "@/components/toy-drop/button";
import { setEpisodeStatus } from "@/server/episodes";
import {
  type ArchiveResult,
  archiveStreamProjects,
  getLiveEpisode,
} from "@/server/picks";

type Step = "confirm" | "confirm_empty" | "idle" | "live";

const WHAT_IT_DOES =
  "This makes an episode of the picked projects and empties the box. It cannot be undone.";

const LABELS: Record<Step, string> = {
  confirm: "Yes, archive",
  confirm_empty: "Empty the box",
  idle: "Archive this stream",
  live: "Archive anyway",
};

function describe(result: ArchiveResult): string {
  switch (result.status) {
    case "archived":
      return result.episode === null
        ? "The box is empty now. No episode was made."
        : `Episode ${result.episode} is archived. Projects: ${result.archived}.`;
    case "empty":
      return "The box is already empty.";
    case "live":
      return `Episode ${result.episode} is live now. If you archive anyway, later picks go to the next episode. ${WHAT_IT_DOES}`;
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
  const [liveEpisode, setLiveEpisode] = useState<number | null>(null);
  const [isWorking, startWorking] = useTransition();

  function show(result: ArchiveResult) {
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
  }

  function ask() {
    startWorking(async () => {
      // Without an answer it goes on: the server checks again when archiving.
      const episode = await getLiveEpisode().catch(() => null);
      if (episode !== null) {
        show({ episode, status: "live" });
        return;
      }
      setLiveEpisode(null);
      setMessage(`End the stream first. ${WHAT_IT_DOES}`);
      setStep("confirm");
    });
  }

  function archive() {
    startWorking(async () => {
      try {
        show(
          await archiveStreamProjects(step === "confirm_empty", liveEpisode)
        );
      } catch {
        setMessage(
          "No answer from the server. Look at the episodes before trying again."
        );
        setStep("idle");
      }
    });
  }

  function endStream(episode: number) {
    startWorking(async () => {
      const result = await setEpisodeStatus(episode, "ended").catch(() => null);
      if (!result?.ok) {
        setMessage(result?.message ?? "No answer from the server. Try again.");
        return;
      }
      setLiveEpisode(null);
      setMessage(`Episode ${episode} has ended. ${WHAT_IT_DOES}`);
      setStep("confirm");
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
        {step === "live" && liveEpisode !== null ? (
          <Button
            busy={isBusy || isWorking}
            onClick={() => endStream(liveEpisode)}
            size="sm"
          >
            End the stream first
          </Button>
        ) : null}
        <Button
          busy={isBusy || isWorking}
          onClick={step === "idle" ? ask : archive}
          size="sm"
          variant={step === "idle" || step === "live" ? "secondary" : "primary"}
        >
          {LABELS[step]}
        </Button>
        {step === "idle" ? null : (
          <Button
            busy={isWorking}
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
