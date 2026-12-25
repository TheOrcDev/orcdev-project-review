export type Tone =
  "blue" | "box" | "coral" | "ink" | "leaf" | "sky" | "studio" | "white";

/** Background, text and focus ring together, so all keep enough contrast. */
export const toneClass: Record<Tone, string> = {
  blue: "bg-sky text-ink [--focus:var(--color-ink)]",
  box: "bg-box text-ink [--focus:var(--color-ink)]",
  coral: "bg-coral text-ink [--focus:var(--color-ink)]",
  ink: "bg-ink text-white [--focus:var(--color-box)]",
  leaf: "bg-leaf-light text-ink [--focus:var(--color-ink)]",
  sky: "bg-sky-light text-ink [--focus:var(--color-ink)]",
  studio: "bg-studio text-ink [--focus:var(--color-ink)]",
  white: "bg-white text-ink [--focus:var(--color-ink)]",
};

const PACK_TONES = ["box", "sky", "coral", "leaf"] as const;

/** Colours for a row of toy cards, in the order they repeat. */
export function packTone(index: number): Tone {
  return PACK_TONES[index % PACK_TONES.length];
}
