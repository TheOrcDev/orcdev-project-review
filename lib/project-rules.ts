import { z } from "zod";

/** Rules for a submitted project, shared by the form and the server. */

export const NAME_MIN = 3;
export const NAME_MAX = 50;
export const DESCRIPTION_MAX = 1000;

// Control characters and marks that change the reading direction of a page.
const HIDDEN_CHARACTERS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;
const HIDDEN_EXCEPT_LINE_BREAKS =
  /[^\P{Cc}\r\n]|[\u202A-\u202E\u2066-\u2069]/gu;
const REPO =
  /^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-z\d](?:-?[a-z\d]){0,38})\/([\w.-]{1,100})(?:[/?#].*)?$/i;
const GIT_SUFFIX = /\.git$/;
const DOTS_ONLY = /^\.*$/;
const X_PREFIX =
  /^(?:https?:\/\/)?(?:(?:www\.|mobile\.)?(?:x|twitter)\.com\/)?@?/i;
const X_SUFFIX = /[/?#].*$/;
const X_HANDLE = /^\w{1,15}$/;

/** `https://github.com/owner/repo` in lower case, or null. */
export function parseRepoUrl(input: string): string | null {
  const [, owner, name] = REPO.exec(input.trim().toLowerCase()) ?? [];
  const repo = name?.replace(GIT_SUFFIX, "");
  return repo && !DOTS_ONLY.test(repo)
    ? `https://github.com/${owner}/${repo}`
    : null;
}

export const projectRules = z.object({
  description: z
    .string()
    .transform((text) => text.replace(HIDDEN_EXCEPT_LINE_BREAKS, "").trim())
    .pipe(
      z
        .string()
        .max(
          DESCRIPTION_MAX,
          `Description can be at most ${DESCRIPTION_MAX} characters.`
        )
    ),
  githubRepoUrl: z.string().transform((input, context) => {
    const url = parseRepoUrl(input);
    if (!url) {
      context.addIssue({
        code: "custom",
        message: input.trim()
          ? "Enter a repository link like github.com/owner/repo."
          : "GitHub repository URL is required.",
      });
      return z.NEVER;
    }
    return url;
  }),
  name: z
    .string()
    .transform((text) => text.replace(HIDDEN_CHARACTERS, "").trim())
    .pipe(
      z
        .string()
        .min(NAME_MIN, `Project name must be at least ${NAME_MIN} characters.`)
        .max(NAME_MAX, `Project name can be at most ${NAME_MAX} characters.`)
    ),
  /** Empty means no handle. */
  xHandle: z.string().transform((input, context) => {
    const handle = input.trim().replace(X_PREFIX, "").replace(X_SUFFIX, "");
    if (handle && !X_HANDLE.test(handle)) {
      context.addIssue({
        code: "custom",
        message:
          "Enter an X handle like @username: up to 15 letters, numbers or underscores.",
      });
      return z.NEVER;
    }
    return handle || null;
  }),
});

export type ProjectInput = z.input<typeof projectRules>;
export type ProjectField = keyof ProjectInput;

/** Expected problems are returned, because production hides thrown messages. */
export type CreateProjectResult =
  | { ok: true }
  | {
      fields?: Partial<Record<ProjectField, string>>;
      message: string;
      ok: false;
    };
