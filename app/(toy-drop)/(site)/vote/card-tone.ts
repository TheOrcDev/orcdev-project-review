import type { Tone } from "@/components/toy-drop/tones";

// No yellow, because the page behind the cards is yellow.
const CARD_TONES: Tone[] = ["sky", "coral", "leaf"];

export function cardTone(index: number): Tone {
  return CARD_TONES[index % CARD_TONES.length];
}
