"use server";

import { type AnyColumn, count, isNull, max, sql } from "drizzle-orm";
import { revalidateTag, unstable_cache } from "next/cache";
import type { z } from "zod";
import { db } from "@/db/drizzle";
import { projects, records } from "@/db/schema";
import {
  type CreateProjectResult,
  JOINER_CHARACTERS,
  type ProjectField,
  type ProjectInput,
  projectRules,
} from "@/lib/project-rules";
import { reserveSubmission } from "@/lib/submission-limit";
import { countPublicPool } from "@/server/pick-queries";

const PROJECTS_TAG = "projects";
/** The record from before it was stored. */
const FIRST_RECORD = 123;
/** Only stops a flood: the biggest queue ever was 123 for a whole stream. */
const FLOOD_PER_TEN_MINUTES = 500;

/** Stores the number of queued projects as the record, if it is higher. */
function raiseRecord() {
  return db.execute(sql`
    WITH queue AS (
      SELECT count(*)::int AS total FROM ${projects}
      WHERE ${projects.resetDate} IS NULL
    ),
    raised AS (
      UPDATE ${records}
      SET highest_project_count = queue.total, updated_at = now()
      FROM queue
      WHERE ${records.highestProjectCount} < queue.total
    )
    INSERT INTO ${records} (highest_project_count)
    SELECT greatest(queue.total, ${FIRST_RECORD}::int) FROM queue
    WHERE NOT EXISTS (SELECT 1 FROM ${records})
  `);
}

/** Two names that look the same are the same: no joiners, one kind of space. */
const plainName = (name: AnyColumn | string) => sql`trim(regexp_replace(
  translate(lower(${name}), ${JOINER_CHARACTERS}, ''), '\\s+', ' ', 'g'
))`;

async function saveProject({
  description,
  githubRepoUrl,
  name,
  xHandle,
}: z.output<typeof projectRules>): Promise<CreateProjectResult> {
  // Older rows can have another spelling or a longer path, like /tree/main.
  const sameRepo = sql`regexp_replace(
    substring(
      lower(trim(${projects.githubRepoUrl}))
      from '^(?:https?://)?(?:www[.])?(github[.]com/[^/?#]+/[^/?#]+)'
    ),
    '([.]git)+$', ''
  ) = ${githubRepoUrl.replace("https://", "")}`;

  try {
    // One transaction. Submissions wait for each other, so each one sees all
    // earlier ones: no duplicates, and the record cannot miss any.
    const [, { rows }] = await db.batch([
      db.execute(sql`SELECT pg_advisory_xact_lock(72002)`),
      db.execute<{ duplicate: boolean; flooded: boolean }>(sql`
        WITH state AS (
          SELECT
            EXISTS (
              SELECT 1 FROM ${projects}
              WHERE ${sameRepo}
                OR (
                  ${plainName(projects.name)} = ${plainName(name)}
                  AND ${projects.resetDate} IS NULL
                )
            ) AS duplicate,
            (
              SELECT count(*) FROM ${projects}
              WHERE ${projects.createdAt} > now() - interval '10 minutes'
            ) >= ${FLOOD_PER_TEN_MINUTES}::int AS flooded
        ),
        added AS (
          INSERT INTO ${projects} (name, description, github_repo_url, x_handle)
          SELECT ${name}, ${description}, ${githubRepoUrl}, ${xHandle}
          FROM state WHERE NOT duplicate AND NOT flooded
        )
        SELECT duplicate, flooded FROM state
      `),
      raiseRecord(),
    ]);
    const [state] = rows;

    if (state.duplicate) {
      return {
        message: "This project is already in the queue for the next stream.",
        ok: false,
      };
    }
    if (state.flooded) {
      return {
        message:
          "Many projects are coming in right now. Try again in a few minutes.",
        ok: false,
      };
    }
  } catch (error) {
    console.error("Saving a project failed", error);
    return { message: "The project could not be saved. Try again.", ok: false };
  }
  return { ok: true };
}

export async function createProject(
  input: ProjectInput
): Promise<CreateProjectResult> {
  // Only the fields in the rules get through, whatever the caller sends.
  const parsed = projectRules.safeParse(input);
  if (!parsed.success) {
    const fields: Partial<Record<ProjectField, string>> = {};
    for (const { message, path } of parsed.error.issues) {
      const field = projectRules.keyof().safeParse(path[0]);
      if (field.success) {
        fields[field.data] ??= message;
      }
    }
    return {
      fields,
      message: Object.values(fields)[0] ?? "Check the form and try again.",
      ok: false,
    };
  }
  const reservation = await reserveSubmission();
  if (!reservation) {
    return {
      message:
        "Many projects came from your connection in a short time. Try again in 10 minutes.",
      ok: false,
    };
  }

  const result = await saveProject(parsed.data);
  if (!result.ok) {
    // Only saved projects count.
    reservation.release();
    return result;
  }

  // Not every page at once: without a database they could not be made again.
  revalidateTag(PROJECTS_TAG, "default");
  return result;
}

export const getProjectCount = unstable_cache(
  async () => {
    try {
      return await countPublicPool();
    } catch (error) {
      throw new Error("Failed to get project count", { cause: error });
    }
  },
  ["project-count"],
  // Short, because a reveal becomes public by waiting, not by a refresh.
  { revalidate: 10, tags: [PROJECTS_TAG] }
);

/** Only reads: it runs on every page. `createProject` stores the record. */
export async function getRecord() {
  try {
    const [[queue], [record]] = await Promise.all([
      db
        .select({ count: count() })
        .from(projects)
        .where(isNull(projects.resetDate)),
      db.select({ highest: max(records.highestProjectCount) }).from(records),
    ]);
    const current = queue?.count ?? 0;

    return {
      current,
      highest: Math.max(record?.highest ?? FIRST_RECORD, current),
    };
  } catch {
    return { current: 0, highest: 0 };
  }
}
