import { getHordeAdmin } from "@/server/horde-queries";
import { secondsUntil } from "../join/seconds-until";
import { HordeWord } from "./horde-word";

/** The secret word for the Horde pick. The draw is on the Orc Machine page. */
export async function HordeControls() {
  // `inDraw` stays out of this page: it is on stream, and a drop would give
  // away a pick before its reveal.
  const { closesAt, entries, hasWord, isDrawn, isOpen } = await getHordeAdmin();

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
