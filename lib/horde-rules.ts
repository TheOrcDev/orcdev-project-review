import { z } from "zod";

/** Rules for joining in for the Horde pick, shared by forms and server. */

/** How long the secret word stays open. */
export const HORDE_MINUTES = 15;
export const WORD_MIN = 3;
export const WORD_MAX = 40;
/** Longer input is refused before anything looks at it. */
const INPUT_MAX = 500;

const INVISIBLE = /\p{Default_Ignorable_Code_Point}/gu;
const SPACES = /\s+/g;
const WORD_MESSAGE = `Choose a word of ${WORD_MIN} to ${WORD_MAX} characters.`;

/** Capitals and extra spaces do not matter: people type it from the stream. */
export const cleanWord = z
  .string()
  .max(INPUT_MAX, WORD_MESSAGE)
  .transform((text) =>
    text
      .normalize("NFKC")
      .replace(INVISIBLE, "")
      .replace(SPACES, " ")
      .trim()
      .toLowerCase()
  );

export const hordeWord = cleanWord.pipe(
  z.string().min(WORD_MIN, WORD_MESSAGE).max(WORD_MAX, WORD_MESSAGE)
);

export const joinHordeRules = z.object({
  githubRepoUrl: z.string().max(INPUT_MAX),
  word: cleanWord,
});

export type JoinHordeInput = z.input<typeof joinHordeRules>;

export type JoinHordeReason =
  | "account"
  | "closed"
  | "error"
  | "not_in_queue"
  | "person_already_in"
  | "project_already_in"
  | "signed_out"
  | "too_many_tries"
  | "wrong_word";

/** Expected problems are returned, because production hides thrown messages. */
export type JoinHordeResult =
  { ok: true } | { message: string; ok: false; reason: JoinHordeReason };

export type HordeActionResult = { ok: true } | { message: string; ok: false };
