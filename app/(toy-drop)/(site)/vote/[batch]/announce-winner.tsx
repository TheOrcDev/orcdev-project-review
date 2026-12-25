"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { toast } from "@/components/toy-drop/toaster";
import type { VoteProject } from "./vote-projects";

/**
 * For OrcDev, after voting has closed. The server counts, so a tie is known
 * only after the first answer. It is then OrcDev's choice.
 */
export function AnnounceWinner({
  projects,
  roundId,
}: {
  projects: VoteProject[];
  roundId: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "sure" | "tie">("idle");
  const [tied, setTied] = useState<string[]>([]);
  const [busy, startAnnouncing] = useTransition();

  function announce(projectId?: string) {
    startAnnouncing(async () => {
      try {
        const res = await fetch("/api/vote/announce", {
          body: JSON.stringify({ projectId, roundId }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        });
        const data = await res.json();
        if (Array.isArray(data.tied)) {
          setTied(data.tied);
          setStep("tie");
          return;
        }
        if (!res.ok) {
          toast(data.error ?? "Failed to announce");
          // Announced in another tab: the page then shows that winner.
          router.refresh();
          return;
        }
        toast("Winner announced!");
        // Only now does the server send the vote counts.
        router.refresh();
      } catch {
        toast("Something went wrong");
      }
    });
  }

  return (
    <Card className="flex flex-wrap items-center justify-between gap-5 sm:p-6">
      <p className="max-w-[60ch] font-bold" role="status">
        {step === "idle"
          ? "Admin: Results are hidden until you announce the winner"
          : null}
        {step === "sure"
          ? "Everybody sees the winner and the votes at once. This cannot be undone."
          : null}
        {step === "tie"
          ? `It is a tie between ${tied.length} projects. Choose the winner.`
          : null}
      </p>
      <div className="flex flex-wrap gap-4">
        {step === "idle" ? (
          <Button onClick={() => setStep("sure")}>Announce winner</Button>
        ) : null}
        {step === "sure" ? (
          <Button busy={busy} onClick={() => announce()}>
            {busy ? "Announcing..." : "Yes, announce"}
          </Button>
        ) : null}
        {step === "tie"
          ? projects
              .filter((project) => tied.includes(project.id))
              .map((project) => (
                <Button
                  busy={busy}
                  className="[overflow-wrap:anywhere]"
                  key={project.id}
                  onClick={() => announce(project.id)}
                >
                  {project.name} wins
                </Button>
              ))
          : null}
        {step === "idle" ? null : (
          <Button
            disabled={busy}
            onClick={() => setStep("idle")}
            variant="secondary"
          >
            Cancel
          </Button>
        )}
      </div>
    </Card>
  );
}
