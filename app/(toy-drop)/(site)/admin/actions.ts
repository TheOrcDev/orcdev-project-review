"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/drizzle";
import { votingRounds } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import { hasErrorCode, UNIQUE_VIOLATION } from "@/lib/db-errors";
import { parseEpisodeNumber, streamLink } from "@/lib/episode-rules";

const MIN_BATCH = 1;
const MIN_DURATION_DAYS = 1;
const DEFAULT_DURATION_DAYS = 7;

export type CreateRoundField =
  "batch" | "durationDays" | "livestreamUrl" | "title";

export interface CreateRoundState {
  error?: string;
  fieldErrors?: Partial<Record<CreateRoundField, string>>;
  /** What was typed, so the form can show it again after an error. */
  values?: Record<CreateRoundField, string>;
}

function readField(formData: FormData, name: CreateRoundField): string {
  return String(formData.get(name) ?? "").trim();
}

function parsePositiveInt(value: string): number | null {
  if (!value) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < MIN_BATCH) {
    return null;
  }

  return parsed;
}

export async function createVotingRound(
  _previousState: CreateRoundState,
  formData: FormData
): Promise<CreateRoundState> {
  if (!(await isAdmin())) {
    return { error: "Only the admin can create a voting round." };
  }

  const batchRaw = readField(formData, "batch");
  const title = readField(formData, "title");
  const livestreamUrlRaw = readField(formData, "livestreamUrl");
  const durationDaysRaw = readField(formData, "durationDays");
  const values = {
    batch: batchRaw,
    durationDays: durationDaysRaw,
    livestreamUrl: livestreamUrlRaw,
    title,
  };

  const fieldErrors: NonNullable<CreateRoundState["fieldErrors"]> = {};

  const batch = parseEpisodeNumber(batchRaw);
  if (batch === null) {
    fieldErrors.batch = "Enter an episode number.";
  }

  if (!title) {
    fieldErrors.title = "Title is required.";
  }

  const link = streamLink.safeParse(livestreamUrlRaw);
  if (!link.success) {
    fieldErrors.livestreamUrl = link.error.issues[0].message;
  }

  const durationDays =
    parsePositiveInt(durationDaysRaw || String(DEFAULT_DURATION_DAYS)) ?? null;
  if (durationDays === null || durationDays < MIN_DURATION_DAYS) {
    fieldErrors.durationDays = "Duration must be at least 1 day.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      error: "Fix the highlighted fields and try again.",
      fieldErrors,
      values,
    };
  }

  const now = new Date();
  const closesAt = new Date(
    now.getTime() +
      (durationDays ?? DEFAULT_DURATION_DAYS) * 24 * 60 * 60 * 1000
  );

  try {
    await db.insert(votingRounds).values({
      batch: batch ?? MIN_BATCH,
      closesAt,
      livestreamUrl: link.data ?? null,
      opensAt: now,
      title,
    });
  } catch (error) {
    if (hasErrorCode(error, UNIQUE_VIOLATION)) {
      return {
        error: "Fix the highlighted fields and try again.",
        fieldErrors: {
          batch: `Episode ${batch} already has a voting round.`,
        },
        values,
      };
    }
    return {
      error: "Could not create the voting round. Try again.",
      values,
    };
  }

  // The front page links to the vote after a stream.
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/vote");
  return {};
}
