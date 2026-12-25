import "server-only";

export const UNIQUE_VIOLATION = "23505";
const MISSING_TABLE = "42P01";
const MISSING_COLUMN = "42703";

/** Looks through wrapped errors for a Postgres error code. */
export function hasErrorCode(error: unknown, code: string): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    ("code" in error && error.code === code) || hasErrorCode(error.cause, code)
  );
}

/** True while a new table or column has not been created yet. */
export function isMissingTable(error: unknown): boolean {
  return (
    hasErrorCode(error, MISSING_TABLE) || hasErrorCode(error, MISSING_COLUMN)
  );
}
