import { z } from "zod";

/** Rules for a submitted project, shared by the form and the server. */

export const NAME_MIN = 3;
export const NAME_MAX = 50;
export const DESCRIPTION_MAX = 1000;

// Joiners are invisible too, but emoji and some scripts need them.
export const JOINER_CHARACTERS = "\u200C\u200D\uFE0E\uFE0F";
const JOINERS = new RegExp(`[${JOINER_CHARACTERS}]`, "g");
/** Characters that show nothing or change the reading direction of a page. */
const INVISIBLE =
  /(?![\r\n\t]|\u200C|\u200D|\uFE0E|\uFE0F)[\p{Cc}\p{Default_Ignorable_Code_Point}\u2800]/gu;
const SPACES = /\s+/g;
const REPO =
  /^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-z\d](?:-?[a-z\d]){0,38})\/([\w.-]{1,100})(?:[/?#].*)?$/i;
const GIT_SUFFIX = /(?:\.git)+$/;
const DOTS_ONLY = /^\.*$/;
const X_HANDLE = /^@?(\w{1,15})$/;
const X_LINK =
  /^(?:https?:\/\/)?(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com\/@?(\w{1,15})(?:[/?#].*)?$/i;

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
    .transform((text) => text.replace(INVISIBLE, "").trim())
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
    .transform((text) =>
      text.replace(INVISIBLE, "").replace(SPACES, " ").trim()
    )
    .pipe(
      z
        .string()
        .refine(
          (text) => text.replace(JOINERS, "").trim().length >= NAME_MIN,
          `Project name must be at least ${NAME_MIN} characters.`
        )
        .max(NAME_MAX, `Project name can be at most ${NAME_MAX} characters.`)
    ),
  /** Empty means no handle. */
  xHandle: z.string().transform((input, context) => {
    const text = input.trim();
    if (!text) {
      return null;
    }
    const [, handle] = X_HANDLE.exec(text) ?? X_LINK.exec(text) ?? [];
    if (!handle) {
      context.addIssue({
        code: "custom",
        message:
          "Enter an X handle like @username: up to 15 letters, numbers or underscores.",
      });
      return z.NEVER;
    }
    return handle;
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
