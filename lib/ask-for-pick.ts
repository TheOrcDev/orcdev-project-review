import { findLostPick, startPick } from "@/server/picks";

/**
 * Presses the pick button for a page. Use the same `requestId` again after a
 * lost answer, and pass when it was first used: then the page gets the pick
 * that press was meant for, never a second one.
 */
export async function askForPick(
  requestId: string,
  seenId: string | null,
  lostAt: number | null
) {
  if (lostAt !== null) {
    const waitedMs = Math.max(0, Date.now() - lostAt);
    const lost = await findLostPick(requestId, seenId, waitedMs);
    if (lost.status !== "nothing") {
      return lost;
    }
  }
  return startPick(requestId, seenId);
}
