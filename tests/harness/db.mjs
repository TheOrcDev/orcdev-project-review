import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { SESSION_TOKENS, TEST_ADMIN_EMAIL, TEST_USER_EMAIL } from "./env.mjs";
import {
  assertThrowawayConnection,
  buildSuiteDatabaseUrl,
  validateThrowawayDatabaseUrl,
} from "./guard.mjs";

export const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

let cachedDdl = null;

export function getSchemaSql() {
  if (cachedDdl) {
    return cachedDdl;
  }
  if (process.env.TEST_SCHEMA_SQL_FILE) {
    cachedDdl = readFileSync(process.env.TEST_SCHEMA_SQL_FILE, "utf8");
    return cachedDdl;
  }

  const bin = path.join(REPO_ROOT, "node_modules", ".bin", "drizzle-kit");
  cachedDdl = execFileSync(bin, ["export", "--sql"], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      NODE_OPTIONS: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  }).toString();
  return cachedDdl;
}

/**
 * Creates a fresh isolated database `toydrop_test_<suiteName>`, applies the
 * current Drizzle schema, and seeds test users/sessions/accounts.
 */
export async function prepareSuiteDatabase(baseUrl, suiteName) {
  const base = validateThrowawayDatabaseUrl(baseUrl);
  const suiteUrl = buildSuiteDatabaseUrl(baseUrl, suiteName);
  const { database: suiteDbName } = validateThrowawayDatabaseUrl(suiteUrl);

  const adminClient = new pg.Client({ connectionString: base.url.toString() });
  await adminClient.connect();
  try {
    await assertThrowawayConnection(adminClient);
    await adminClient.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
      [suiteDbName]
    );
    await adminClient.query(`DROP DATABASE IF EXISTS "${suiteDbName}"`);
    await adminClient.query(`CREATE DATABASE "${suiteDbName}"`);
  } finally {
    await adminClient.end();
  }

  const suiteClient = new pg.Client({ connectionString: suiteUrl });
  await suiteClient.connect();
  try {
    await assertThrowawayConnection(suiteClient);
    await suiteClient.query(getSchemaSql());
    await seedAuthRows(suiteClient);
  } finally {
    await suiteClient.end();
  }

  return { suiteDbName, suiteUrl };
}

/**
 * Resets the base throwaway database schema and auth rows (used before `next build`).
 */
export async function resetBaseDatabase(baseUrl) {
  const validated = validateThrowawayDatabaseUrl(baseUrl);
  const client = new pg.Client({ connectionString: validated.url.toString() });
  await client.connect();
  try {
    await assertThrowawayConnection(client);
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
    await client.query(getSchemaSql());
    await seedAuthRows(client);
  } finally {
    await client.end();
  }
  return validated;
}

export async function dropSuiteDatabase(baseUrl, suiteDbName) {
  const base = validateThrowawayDatabaseUrl(baseUrl);
  validateThrowawayDatabaseUrl(new URL(`/${suiteDbName}`, base.url).toString());
  const adminClient = new pg.Client({ connectionString: base.url.toString() });
  await adminClient.connect();
  try {
    await assertThrowawayConnection(adminClient);
    await adminClient.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
      [suiteDbName]
    );
    await adminClient.query(`DROP DATABASE IF EXISTS "${suiteDbName}"`);
  } finally {
    await adminClient.end();
  }
}

export async function seedAuthRows(client) {
  await client.query(
    `INSERT INTO users (id, name, email, email_verified)
     VALUES
       ('test-admin', 'Test Admin', $1, true),
       ('test-user', 'Test Visitor', $2, true)
     ON CONFLICT (id) DO NOTHING`,
    [TEST_ADMIN_EMAIL, TEST_USER_EMAIL]
  );
  await client.query(
    `INSERT INTO sessions (id, token, user_id, expires_at)
     VALUES
       ('test-s-admin', $1, 'test-admin', now() + interval '30 days'),
       ('test-s-user', $2, 'test-user', now() + interval '30 days')
     ON CONFLICT (id) DO UPDATE SET expires_at = now() + interval '30 days'`,
    [SESSION_TOKENS.admin, SESSION_TOKENS.user]
  );
  await client.query(
    `INSERT INTO accounts (id, account_id, provider_id, user_id, access_token)
     VALUES
       ('test-a-admin', '7549148', 'github', 'test-admin', 'test-token'),
       ('test-a-user', '1', 'github', 'test-user', 'test-token')
     ON CONFLICT (id) DO NOTHING`
  );
}

/**
 * Clears queue, pick, episode-review, and verification tables and inserts
 * made-up waiting projects for deterministic tests.
 */
export async function seedQueue(
  pool,
  projectCount = 10,
  { episodes = 7, picked = 0 } = {}
) {
  await pool.query(
    "TRUNCATE projects, picks, reviewed_projects, previously_submitted_projects, verifications CASCADE"
  );
  if (projectCount > 0) {
    await pool.query(
      `INSERT INTO projects (name, description, github_repo_url, x_handle, deleted_at)
       SELECT
         'Project ' || i,
         'Made-up test project ' || i,
         'https://github.com/toy-drop-sample/p-' || i,
         CASE WHEN i % 2 = 0 THEN 'sample_' || i END,
         CASE WHEN i <= $2 THEN now() END
       FROM generate_series(1, $1::int) AS i`,
      [projectCount, picked]
    );
  }
  if (episodes > 0) {
    await pool.query(
      `INSERT INTO reviewed_projects (name, description, github_repo_url, batch)
       VALUES ('Past Episode Placeholder', 'Seeded past episode', 'https://github.com/toy-drop-sample/past', $1)`,
      [episodes]
    );
  }
}

export async function readQueueState(pool) {
  const { rows } = await pool.query(`
    SELECT
      (SELECT count(*)::int FROM projects) AS total,
      (SELECT count(*)::int FROM projects WHERE deleted_at IS NULL AND reset_date IS NULL) AS pool,
      (SELECT count(*)::int FROM picks) AS picks,
      (SELECT count(*)::int FROM picks WHERE revealed_at IS NULL AND voided_at IS NULL) AS open,
      (SELECT count(*)::int FROM reviewed_projects WHERE name <> 'Past Episode Placeholder') AS reviewed,
      (SELECT count(*)::int FROM previously_submitted_projects) AS previous
  `);
  return rows[0];
}
