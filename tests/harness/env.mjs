import { createHmac } from "node:crypto";
import path from "node:path";

export const TEST_AUTH_SECRET =
  "local-test-suite-secret-never-used-in-production-0123456789";

export const TEST_ADMIN_EMAIL = "admin@example.test";
export const TEST_USER_EMAIL = "visitor@example.test";

export const SESSION_TOKENS = {
  admin: "test-admin-session",
  user: "test-user-session",
};

const PRELOAD_PATH = path.resolve(import.meta.dirname, "preload.cjs");

export function signedSessionCookie(role) {
  const token = SESSION_TOKENS[role];
  if (!token) {
    throw new Error(`Unknown test role "${role}".`);
  }
  const signature = createHmac("sha256", TEST_AUTH_SECRET)
    .update(token)
    .digest("base64");
  return encodeURIComponent(`${token}.${signature}`);
}

export function cookieHeaderFor(role) {
  if (!role) {
    return {};
  }
  return {
    cookie: `better-auth.session_token=${signedSessionCookie(role)}`,
  };
}

export function appEnvFor({
  appPort,
  blockExternal = true,
  dbName,
  extraEnv = {},
  proxyUrl,
}) {
  const baseUrl = `http://127.0.0.1:${appPort}`;
  return {
    ...process.env,
    ADMIN_EMAIL: TEST_ADMIN_EMAIL,
    BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
    BETTER_AUTH_URL: baseUrl,
    // RFC 2606 .invalid TLD never resolves; preload.cjs routes it to proxyUrl.
    DATABASE_URL: `postgres://test:test@db.test.invalid/${dbName}`,
    GITHUB_CLIENT_ID: "test-github-client-id",
    GITHUB_CLIENT_SECRET: "test-github-client-secret",
    NEXT_TELEMETRY_DISABLED: "1",
    NODE_OPTIONS: `--require ${PRELOAD_PATH}`,
    PORT: String(appPort),
    TEST_BLOCK_EXTERNAL: blockExternal ? "1" : "0",
    TEST_SQL_PROXY: proxyUrl,
    ...extraEnv,
  };
}
