import { getHordeAdmin } from "@/server/horde-queries";
import { secondsUntil } from "../join/seconds-until";
import { HordeWord } from "./horde-word";

/**
 * The secret word for the Horde pick. This page is on stream, so `inDraw` stays
 * out of it: fewer numbers, fewer hints about who was picked.
 */
export async function HordeControls() {
  const state = await getHordeAdmin();
  if (!state) {
    return null;
  }

  const { closesAt, entries, hasWord, isDrawn, isOpen } = state;
  return (
    <HordeWord
      entries={entries}
      hasWord={hasWord}
      isDrawn={isDrawn}
      isOpen={isOpen}
      secondsLeft={isOpen ? secondsUntil(closesAt) : 0}
    />
  );
}
