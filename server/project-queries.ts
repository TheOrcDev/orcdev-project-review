import "server-only";
import { sql } from "drizzle-orm";
import { projects } from "@/db/schema";

/**
 * True for the project with this repo, given as `parseRepoUrl` returns it.
 * Older rows can have another spelling or a longer path, like /tree/main.
 */
export const isRepo = (repoUrl: string) => sql`regexp_replace(
  substring(
    lower(trim(${projects.githubRepoUrl}))
    from '^(?:https?://)?(?:www[.])?(github[.]com/[^/?#]+/[^/?#]+)'
  ),
  '([.]git)+$', ''
) = ${repoUrl.replace("https://", "")}`;
