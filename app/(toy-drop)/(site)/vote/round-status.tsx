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
  closed: { label: "Closed", tone: "box" },
  open: { label: "Open", tone: "leaf" },
  upcoming: { label: "Upcoming", tone: "sky" },
} as const;

export function RoundBadge({ status }: { status: RoundStatus }) {
  const { label, tone } = badges[status];
  return <Badge tone={tone}>{label}</Badge>;
}
