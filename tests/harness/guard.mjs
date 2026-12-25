/**
 * Database safety guard for the test suite.
 * Refuses any database URL or live connection that is not a local throwaway
 * Postgres database whose name starts with `toydrop_test`.
 */

export const ALLOWED_DB_PREFIX = "toydrop_test";

const ALLOWED_HOSTS = new Set(["127.0.0.1", "localhost"]);
const DB_NAME_PATTERN = /^toydrop_test(?:_[a-z0-9_]{1,40})?$/;
const SUITE_NAME_PATTERN = /^[a-z0-9_]{1,32}$/;
const LEADING_SLASH_RE = /^\//;
const FORBIDDEN_HOST_HINT =
  /(?:neon\.tech|neon\.build|vercel-storage|supabase|amazonaws)/i;
const PRIVATE_OR_LOOPBACK_IP =
  /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|::1(?:\/|$))/;

/**
 * Validates that `rawUrl` points exclusively to a local throwaway test database.
 * Throws an Error if the URL is missing, remote, or does not use the required prefix.
 */
export function validateThrowawayDatabaseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    throw new Error(
      "Refusing to run tests: TEST_DATABASE_URL is not set to a local throwaway Postgres database."
    );
  }

  if (FORBIDDEN_HOST_HINT.test(rawUrl)) {
    throw new Error(
      "Refusing to run tests: database URL looks like a hosted database."
    );
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch (error) {
    throw new Error(
      "Refusing to run tests: TEST_DATABASE_URL is not a valid URL.",
      { cause: error }
    );
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(
      `Refusing to run tests: unsupported protocol "${parsed.protocol}". Expected postgres://.`
    );
  }

  // pg lets query parameters like ?host= or ?port= override the parsed URL host/port.
  if (
    parsed.search !== "" ||
    parsed.hash !== "" ||
    rawUrl.includes("?") ||
    rawUrl.includes("#")
  ) {
    throw new Error(
      "Refusing to run tests: TEST_DATABASE_URL must not contain a query string or hash."
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    throw new Error(
      `Refusing to run tests: database host "${host}" is not local (only 127.0.0.1 or localhost allowed).`
    );
  }

  const database = parsed.pathname.replace(LEADING_SLASH_RE, "");
  if (!DB_NAME_PATTERN.test(database)) {
    throw new Error(
      `Refusing to run tests: database name "${database}" must start with "${ALLOWED_DB_PREFIX}".`
    );
  }

  return {
    database,
    host,
    port: parsed.port ? Number(parsed.port) : 5432,
    url: parsed,
  };
}

/**
 * Builds a validated per-suite database URL (`toydrop_test_<suiteName>`) on the
 * same local throwaway Postgres instance.
 */
export function buildSuiteDatabaseUrl(baseUrl, suiteName) {
  const validated = validateThrowawayDatabaseUrl(baseUrl);
  if (!SUITE_NAME_PATTERN.test(suiteName)) {
    throw new Error(
      `Invalid test suite name "${suiteName}": expected lowercase letters, digits, or underscores.`
    );
  }

  const nextUrl = new URL(validated.url.toString());
  nextUrl.pathname = `/${ALLOWED_DB_PREFIX}_${suiteName}`;
  validateThrowawayDatabaseUrl(nextUrl.toString());
  return nextUrl.toString();
}

/**
 * Verifies an already-open pg Client or Pool is connected to a local throwaway
 * database before any destructive SQL runs.
 */
export async function assertThrowawayConnection(client) {
  const { rows } = await client.query(
    "SELECT current_database() AS db, inet_server_addr()::text AS addr"
  );
  const [row] = rows;
  if (!(row && DB_NAME_PATTERN.test(row.db))) {
    throw new Error(
      `Refusing to touch database "${row?.db ?? "unknown"}": name must start with "${ALLOWED_DB_PREFIX}".`
    );
  }

  if (row.addr !== null && !PRIVATE_OR_LOOPBACK_IP.test(row.addr)) {
    throw new Error(
      `Refusing to touch database on non-local address "${row.addr}".`
    );
  }
}
