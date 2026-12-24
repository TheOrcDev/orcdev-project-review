"use server";

import { and, count, desc, eq, isNull, max, sql } from "drizzle-orm";
import {
  refresh,
  revalidatePath,
  revalidateTag,
  unstable_cache,
} from "next/cache";
import type { z } from "zod";
import { db } from "@/db/drizzle";
import {
  previouslySubmittedProjects,
  projects,
  records,
  reviewedProjects,
  type SelectProject,
} from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import {
  type CreateProjectResult,
  type ProjectField,
  type ProjectInput,
  projectRules,
} from "@/lib/project-rules";
import { reserveSubmission } from "@/lib/submission-limit";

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
    '[.]git$', ''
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
                  lower(${projects.name}) = lower(${name})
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

  revalidateTag(PROJECTS_TAG, "default");
  revalidatePath("/", "layout");
  refresh();
  return result;
}

export const getProjectCount = unstable_cache(
  async () => {
    try {
      const [totalProjects] = await db
        .select({ count: count() })
        .from(projects)
        .where(isNull(projects.resetDate));

      return totalProjects?.count ?? 0;
    } catch (error) {
      throw new Error("Failed to get project count", { cause: error });
    }
  },
  ["project-count"],
  { tags: [PROJECTS_TAG] }
);

interface RandomProject {
  pickedProject: SelectProject;
  projects: SelectProject[];
}

export async function getRandomProject(): Promise<RandomProject> {
  if (!(await isAdmin())) {
    throw new Error("Unauthorized");
  }

  try {
    const random10Projects = await db.query.projects.findMany({
      limit: 10,
      orderBy: sql`RANDOM()`,
      where: and(isNull(projects.resetDate), isNull(projects.deletedAt)),
    });

    const pickedProject =
      random10Projects[Math.floor(Math.random() * random10Projects.length)];

    await db
      .update(projects)
      .set({
        deletedAt: sql`NOW()`,
      })
      .where(eq(projects.id, pickedProject.id));

    return {
      pickedProject,
      projects: random10Projects.filter(
        (project) => project.id !== pickedProject.id
      ),
    };
  } catch (error) {
    throw new Error("Failed to get random project", { cause: error });
  }
}

export async function getReviewedProjects() {
  try {
    const allReviewedProjects = await db.query.reviewedProjects.findMany({
      orderBy: desc(reviewedProjects.batch),
    });

    return allReviewedProjects;
  } catch (error) {
    throw new Error("Failed to get reviewed projects", { cause: error });
  }
}

export async function deleteAllProjectsAndAddToReviewedProjects() {
  if (!(await isAdmin())) {
    throw new Error("Unauthorized");
  }

  try {
    await db.execute(sql`
      WITH next_batch AS (
        SELECT COALESCE(MAX(${reviewedProjects.batch}), 0) + 1 AS batch
        FROM ${reviewedProjects}
        WHERE ${reviewedProjects.batch} IS NOT NULL
      ),
      reviewed_insert AS (
        INSERT INTO ${reviewedProjects} (
          name,
          github_repo_url,
          description,
          x_handle,
          batch
        )
        SELECT
          ${projects.name},
          ${projects.githubRepoUrl},
          ${projects.description},
          ${projects.xHandle},
          next_batch.batch
        FROM ${projects}
        CROSS JOIN next_batch
        WHERE ${projects.deletedAt} IS NOT NULL
        RETURNING ${reviewedProjects.id}
      ),
      previous_insert AS (
        INSERT INTO ${previouslySubmittedProjects} (
          name,
          github_repo_url,
          description,
          x_handle
        )
        SELECT
          ${projects.name},
          ${projects.githubRepoUrl},
          ${projects.description},
          ${projects.xHandle}
        FROM ${projects}
        ON CONFLICT (github_repo_url) DO NOTHING
        RETURNING ${previouslySubmittedProjects.id}
      )
      DELETE FROM ${projects}
    `);

    revalidateTag(PROJECTS_TAG, "default");
    revalidatePath("/", "layout");
    revalidatePath("/orc-machine");
    revalidatePath("/reviewed-projects");
  } catch (error) {
    throw new Error(
      "Failed to delete all projects and add to reviewed projects",
      { cause: error }
    );
  }
}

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
