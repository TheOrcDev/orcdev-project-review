"use strict";
// Loaded only into test app processes via NODE_OPTIONS.
// Redirects *.test.invalid database calls to the local throwaway SQL proxy,
// fakes api.github.com, refuses real Neon hosts, and blocks external runtime calls.

const realFetch = globalThis.fetch;
const NEON_HOST = /(^|\.)neon\.(tech|build)$/i;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

function parseProxyUrl() {
  const raw = process.env.TEST_SQL_PROXY;
  if (!raw) {
    throw new Error("Test harness: TEST_SQL_PROXY is not configured.");
  }
  const parsed = new URL(raw);
  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
    throw new Error(
      `Test harness: refusing non-local TEST_SQL_PROXY host "${parsed.hostname}".`
    );
  }
  return parsed.origin;
}

function fakeGitHubResponse(pathname, init) {
  const token = new Headers(init?.headers).get("authorization") ?? "";
  if (pathname === "/user" && token.endsWith("test-down")) {
    return new Response(null, { status: 503 });
  }
  if (pathname === "/user") {
    return Response.json({
      created_at: token.endsWith("test-young")
        ? new Date().toISOString()
        : "2020-01-01T00:00:00Z",
      login: "test-visitor",
      public_repos: token.endsWith("test-few") ? 1 : 12,
    });
  }
  if (pathname.startsWith("/user/starred/")) {
    return new Response(null, { status: 204 });
  }
  return Response.json({ message: "Test harness: not faked" }, { status: 404 });
}

globalThis.fetch = (input, init) => {
  const url = new URL(
    String(
      typeof input === "object" && input !== null && "url" in input
        ? input.url
        : input
    ),
    "http://127.0.0.1"
  );

  if (url.hostname.endsWith(".test.invalid")) {
    return realFetch(`${parseProxyUrl()}/sql`, init);
  }

  if (NEON_HOST.test(url.hostname)) {
    throw new Error(
      `Test harness: refusing to contact a real Neon database (${url.hostname}).`
    );
  }

  if (url.hostname === "api.github.com") {
    return Promise.resolve(fakeGitHubResponse(url.pathname, init));
  }

  if (
    process.env.TEST_BLOCK_EXTERNAL === "1" &&
    !LOCAL_HOSTS.has(url.hostname.toLowerCase())
  ) {
    throw new Error(
      `Test harness: refusing external network request to ${url.hostname}.`
    );
  }

  return realFetch(input, init);
};
