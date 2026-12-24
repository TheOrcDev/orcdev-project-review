import type { ReactNode } from "react";
import { Badge } from "@/components/toy-drop/badge";
import type { SelectVotingRound } from "@/db/schema";

export type RoundStatus = "closed" | "open" | "upcoming";

export function getRoundStatus(
  round: Pick<SelectVotingRound, "closesAt" | "opensAt">
): RoundStatus {
  const now = new Date();
  if (now < round.opensAt) {
    return "upcoming";
  }
  return now > round.closesAt ? "closed" : "open";
}

const badges = {
  closed: { label: "Closed", tone: "studio" },
  open: { label: "Open", tone: "leaf" },
  upcoming: { label: "Upcoming", tone: "sky" },
} as const;

/** The same colour for a status everywhere. The text can say more. */
export function RoundBadge({
  children,
  status,
}: {
  children?: ReactNode;
  status: RoundStatus;
}) {
  const { label, tone } = badges[status];
  return (
    // The rim keeps the pale badge visible on white cards.
    <Badge
      className={status === "closed" ? "ring-2 ring-ink/20 ring-inset" : ""}
      tone={tone}
    >
      {children ?? label}
    </Badge>
  );
}
