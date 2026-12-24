import "server-only";

export const UNIQUE_VIOLATION = "23505";
export const MISSING_TABLE = "42P01";

/** Looks through wrapped errors for a Postgres error code. */
export function hasErrorCode(error: unknown, code: string): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    ("code" in error && error.code === code) || hasErrorCode(error.cause, code)
  );
}
