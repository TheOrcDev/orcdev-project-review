export type Tone =
  "blue" | "box" | "coral" | "ink" | "leaf" | "sky" | "studio" | "white";

/** Background and text together, so text always keeps enough contrast. */
export const toneClass: Record<Tone, string> = {
  blue: "bg-sky text-ink",
  box: "bg-box text-ink",
  coral: "bg-coral text-ink",
  ink: "bg-ink text-white",
  leaf: "bg-leaf-light text-ink",
  sky: "bg-sky-light text-ink",
  studio: "bg-studio text-ink",
  white: "bg-white text-ink",
};

const PACK_TONES = ["box", "sky", "coral", "leaf"] as const;

/** Colours for a row of toy cards, in the order they repeat. */
export function packTone(index: number): Tone {
  return PACK_TONES[index % PACK_TONES.length];
}
