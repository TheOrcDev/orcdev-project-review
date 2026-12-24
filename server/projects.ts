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
    const [newProject] = await db
      .insert(projects)
      .values({
        ...project,
        githubRepoUrl: normalizedUrl,
        xHandle: normalizeXHandle(project.xHandle),
      })
      .returning();

    // Check if current count beats the record
    const [currentCount] = await db
      .select({ count: count() })
      .from(projects)
      .where(isNull(projects.resetDate));

    const currentTotal = currentCount?.count ?? 0;
    const [record] = await db.select().from(records).limit(1);

    if (!record) {
      await db.insert(records).values({ highestProjectCount: currentTotal });
    } else if (currentTotal > record.highestProjectCount) {
      await db
        .update(records)
        .set({
          highestProjectCount: currentTotal,
          updatedAt: sql`NOW()`,
        })
        .where(eq(records.id, record.id));
    }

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

export async function getRecord() {
  try {
    const [currentCount] = await db
      .select({ count: count() })
      .from(projects)
      .where(isNull(projects.resetDate));

    const current = currentCount?.count ?? 0;
    const [record] = await db.select().from(records).limit(1);

    // Auto-seed record if it doesn't exist
    if (!record) {
      await db.insert(records).values({ highestProjectCount: 123 });
      return { current, highest: 123 };
    }

    if (current > record.highestProjectCount) {
      await db
        .update(records)
        .set({ highestProjectCount: current, updatedAt: sql`NOW()` })
        .where(eq(records.id, record.id));
      return { current, highest: current };
    }

    return { current, highest: record.highestProjectCount };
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
