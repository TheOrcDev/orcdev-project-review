import { getHordeAdmin } from "@/server/horde-queries";
import { secondsUntil } from "../join/seconds-until";
import { HordeWord } from "./horde-word";

/** The secret word for the Horde pick. The draw is on the Orc Machine page. */
export async function HordeControls() {
  const { closesAt, entries, hasWord, inDraw, isDrawn, isOpen } =
    await getHordeAdmin();

  return (
    <HordeWord
      entries={entries}
      hasWord={hasWord}
      inDraw={inDraw}
      isDrawn={isDrawn}
      isOpen={isOpen}
      secondsLeft={isOpen ? secondsUntil(closesAt) : 0}
    />
  );
}
