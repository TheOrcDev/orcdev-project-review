/** The machine with a cabinet, or a claw above an open heap. */
export const ROOMS = ["cabinet", "pit"] as const;
/** Seconds from the press to the name, for a big pick. */
export const LENGTHS = [8, 12, 16] as const;
export const SOUND_SETS = ["punchy", "soft"] as const;
/** "auto": the first pick is long, later ones are short. */
export const PACES = ["auto", "long", "short"] as const;

export type Room = (typeof ROOMS)[number];
export type Seconds = (typeof LENGTHS)[number];
export type SoundSet = (typeof SOUND_SETS)[number];
export type Pace = (typeof PACES)[number];

/** What the machine calls its insides. */
export const INSIDES: Record<Room, string> = { cabinet: "box", pit: "pit" };

/** The one place to change the machine. OrcDev chose these three. */
export const CLAW_DEFAULTS: { room: Room; seconds: Seconds; sounds: SoundSet } =
  {
    room: "pit",
    seconds: 12,
    sounds: "punchy",
  };
