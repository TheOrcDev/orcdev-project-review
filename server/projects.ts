"use server";

import {
  and,
  count,
  desc,
  eq,
  isNotNull,
  isNull,
  max,
  or,
  sql,
} from "drizzle-orm";
import {
  refresh,
  revalidatePath,
  revalidateTag,
  unstable_cache,
} from "next/cache";
import { db } from "@/db/drizzle";
import {
  type InsertProject,
  projects,
  records,
  reviewedProjects,
  type SelectProject,
} from "@/db/schema";
import { countPublicPool } from "@/server/pick-queries";

const PROJECTS_TAG = "projects";
/** The record from before it was stored. */
const FIRST_RECORD = 123;
const TRAILING_SLASH_RE = /\/+$/;

export async function getProjects() {
  try {
    const allProjects = await db.query.projects.findMany();
    return allProjects;
  } catch (error) {
    throw new Error("Failed to get projects", { cause: error });
  }
}

const X_URL_RE = /^https?:\/\/(www\.)?(x|twitter)\.com\//i;
const LEADING_AT_RE = /^@/;
const URL_SPLIT_RE = /[/?#]/;

function normalizeGithubUrl(url: string): string {
  return url.replace(TRAILING_SLASH_RE, "").toLowerCase().trim();
}

function normalizeXHandle(raw?: string | null): string | null {
  if (!raw) {
    return null;
  }
  let handle = raw.trim();
  if (!handle) {
    return null;
  }
  // Strip full URL: https://x.com/user or https://twitter.com/user
  handle = handle.replace(X_URL_RE, "");
  // Strip leading @
  handle = handle.replace(LEADING_AT_RE, "");
  // Remove trailing slashes or query params
  const [normalizedHandle] = handle.split(URL_SPLIT_RE);
  handle = normalizedHandle;
  return handle || null;
}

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

export async function createProject(
  project: InsertProject
): Promise<string | SelectProject> {
  const normalizedUrl = normalizeGithubUrl(project.githubRepoUrl);

  const check = await db.query.projects.findFirst({
    where: and(
      or(
        eq(projects.name, project.name),
        sql`LOWER(TRIM(TRAILING '/' FROM ${projects.githubRepoUrl})) = ${normalizedUrl}`
      ),
      isNull(projects.resetDate)
    ),
  });

  if (check) {
    return "Project already submitted for the next stream.";
  }

  try {
    // One transaction. Submissions wait for each other, so each one counts all
    // earlier ones and the record cannot miss any.
    const [, [newProject]] = await db.batch([
      db.execute(sql`SELECT pg_advisory_xact_lock(72002)`),
      db
        .insert(projects)
        .values({
          ...project,
          githubRepoUrl: normalizedUrl,
          xHandle: normalizeXHandle(project.xHandle),
        })
        .returning(),
      raiseRecord(),
    ]);

    revalidateTag(PROJECTS_TAG, "default");
    revalidatePath("/", "layout");
    refresh();
    return newProject;
  } catch (error) {
    throw new Error("Failed to create project", { cause: error });
  }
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

export async function getBatchCount() {
  try {
    const [batchCount] = await db
      .select({ count: max(reviewedProjects.batch) })
      .from(reviewedProjects)
      .where(isNotNull(reviewedProjects.batch));

    return batchCount?.count ?? 0;
  } catch (error) {
    throw new Error("Failed to get batch count", { cause: error });
  }
}
