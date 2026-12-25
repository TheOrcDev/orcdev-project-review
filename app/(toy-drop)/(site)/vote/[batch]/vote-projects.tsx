"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Badge } from "@/components/toy-drop/badge";
import { Button } from "@/components/toy-drop/button";
import { Card, PackCard } from "@/components/toy-drop/card";
import { Notice } from "@/components/toy-drop/notice";
import { TextLink } from "@/components/toy-drop/text-link";
import { toast } from "@/components/toy-drop/toaster";
import { cn } from "@/lib/utils";
import { cardTone } from "../card-tone";
import type { RoundStatus } from "../round-status";

export interface VoteProject {
  description: string;
  githubRepoUrl: string;
  id: string;
  /** Keeps a project's colour and orc the same when the order changes. */
  look: number;
  name: string;
  /** Null until the winner is announced. */
  voteCount: number | null;
}

function normalizeGithubUrl(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }
  return `https://${url}`;
}

/** Takes over keyboard focus from the vote button it replaces. */
function YourVote({ takeFocus }: { takeFocus: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (takeFocus) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [takeFocus]);

  return (
    <Badge ref={ref} tabIndex={-1}>
      Your vote
    </Badge>
  );
}

function VoteCount({ count }: { count: number }) {
  return (
    <p>
      {/* Not the display font: its 0 closes up into a blob on a stream. */}
      <span className="font-extrabold text-4xl tabular-nums leading-none">
        {count}
      </span>{" "}
      {count === 1 ? "vote" : "votes"}
    </p>
  );
}

interface VoteProjectsProps {
  existingVoteProjectId: string | null;
  isAdmin: boolean;
  projects: VoteProject[];
  roundId: string;
  status: RoundStatus;
  winnerId: string | null;
}

export function VoteProjects({
  existingVoteProjectId,
  isAdmin,
  projects,
  roundId,
  status,
  winnerId,
}: VoteProjectsProps) {
  const router = useRouter();
  const [votedFor, setVotedFor] = useState<string | null>(
    existingVoteProjectId
  );
  const [loading, setLoading] = useState<string | null>(null);
  const [announcing, startAnnouncing] = useTransition();
  const isOpen = status === "open";

  function handleAnnounce() {
    startAnnouncing(async () => {
      try {
        const res = await fetch("/api/vote/announce", {
          body: JSON.stringify({ roundId }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error ?? "Failed to announce");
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

  async function handleVote(projectId: string) {
    setLoading(projectId);

    try {
      const res = await fetch("/api/vote", {
        body: JSON.stringify({ projectId, roundId }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      const data = await res.json();

      if (!res.ok) {
        toast(data.error ?? "Failed to vote");
        return;
      }

      setVotedFor(projectId);
      toast("Vote cast!");
    } catch {
      toast("Something went wrong");
    } finally {
      setLoading(null);
    }
  }

  return (
    <>
      {isAdmin && status === "closed" && !winnerId ? (
        <Card className="flex flex-wrap items-center justify-between gap-5 sm:p-6">
          <p className="font-bold">
            Admin: Results are hidden until you announce the winner
          </p>
          <Button busy={announcing} onClick={handleAnnounce}>
            {announcing ? "Announcing..." : "Announce winner"}
          </Button>
        </Card>
      ) : null}

      {isOpen && votedFor ? (
        <Notice className="max-w-2xl" title="Vote cast!" tone="success" />
      ) : null}
      {isOpen && !votedFor ? (
        <p className="text-xl">You have one vote. Give it to your favorite.</p>
      ) : null}

      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[84rem]:grid-cols-5">
        {projects.map((project) => {
          const isWinner = winnerId === project.id;
          const isVoted = votedFor === project.id;

          return (
            <li key={project.id}>
              <PackCard
                className={cn("h-full", isWinner && "ring-4 ring-ink")}
                description={project.description}
                headingLevel="h2"
                label={isWinner ? <Badge>Winner</Badge> : null}
                orc={project.look}
                title={project.name}
                tone={cardTone(project.look)}
              >
                <p className="mt-3 text-base leading-snug [overflow-wrap:anywhere]">
                  <TextLink
                    aria-label={`View ${project.name} on GitHub`}
                    href={normalizeGithubUrl(project.githubRepoUrl)}
                  >
                    {project.githubRepoUrl.replace("https://github.com/", "")}
                  </TextLink>
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-4 pt-5 empty:hidden">
                  {project.voteCount === null ? null : (
                    <VoteCount
                      count={
                        project.voteCount +
                        (isVoted && !existingVoteProjectId ? 1 : 0)
                      }
                    />
                  )}
                  {isVoted ? (
                    <YourVote takeFocus={!existingVoteProjectId} />
                  ) : null}
                  {isOpen && !votedFor ? (
                    <Button
                      aria-label={`Vote for ${project.name}`}
                      busy={loading === project.id}
                      disabled={loading !== null && loading !== project.id}
                      onClick={() => handleVote(project.id)}
                    >
                      {loading === project.id ? "Voting..." : "Vote"}
                    </Button>
                  ) : null}
                </div>
              </PackCard>
            </li>
          );
        })}
      </ul>
    </>
  );
}
