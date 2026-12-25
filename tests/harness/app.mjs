import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import pg from "pg";
import { dropSuiteDatabase, prepareSuiteDatabase, REPO_ROOT } from "./db.mjs";
import { appEnvFor, cookieHeaderFor } from "./env.mjs";
import { assertThrowawayConnection } from "./guard.mjs";
import { startSqlProxy } from "./proxy.mjs";

const MANIFEST_PATH = path.join(
  REPO_ROOT,
  ".next",
  "server",
  "server-reference-manifest.json"
);

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function loadActionManifest() {
  if (!existsSync(MANIFEST_PATH)) {
    throw new Error(
      `Missing Next.js build manifest at ${MANIFEST_PATH}. Run \`pnpm build\` or \`pnpm test\` first.`
    );
  }
  const parsed = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  return parsed.node ?? {};
}

const FLIGHT_ROW_RE = /^([0-9a-f]+):(.*)$/s;

function parseFlightReply(status, body) {
  const rows = Object.fromEntries(
    body
      .split("\n")
      .map((line) => line.match(FLIGHT_ROW_RE))
      .filter(Boolean)
      .map((match) => [match[1], match[2]])
  );
  if (!rows["0"]) {
    throw new Error(
      `Unexpected Server Action response (${status}): ${body.slice(0, 300)}`
    );
  }
  const ref = JSON.parse(rows["0"]).a;
  const rawValue =
    typeof ref === "string" && ref.startsWith("$@")
      ? rows[ref.slice(2)]
      : JSON.stringify(ref);
  if (rawValue === undefined || rawValue.startsWith("E")) {
    throw new Error(`Server Action failed (${status}): ${rawValue}`);
  }
  return rawValue === '"$undefined"' ? undefined : JSON.parse(rawValue);
}

async function waitForServer(baseUrl, child, getLogs) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(
        `Next.js server exited early with code ${child.exitCode}:\n${getLogs()}`
      );
    }
    try {
      // Sequential readiness polling while waiting for server startup.
      const res = await fetch(`${baseUrl}/login`, { redirect: "manual" });
      if (res.status < 500) {
        return;
      }
    } catch {
      // Still starting up.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(
    `Next.js server did not become ready at ${baseUrl}:\n${getLogs()}`
  );
}

/**
 * Boots an isolated throwaway database, local Neon SQL proxy, and compiled
 * Next.js server for one integration test suite.
 */
export async function createSuiteApp(suiteName, { extraEnv = {} } = {}) {
  const baseDbUrl = process.env.TEST_DATABASE_URL;
  const { suiteDbName, suiteUrl } = await prepareSuiteDatabase(
    baseDbUrl,
    suiteName
  );

  const pool = new pg.Pool({ connectionString: suiteUrl, max: 20 });
  pool.on("error", () => undefined);
  await assertThrowawayConnection(pool);

  const proxy = await startSqlProxy(suiteUrl);
  const appPort = await findFreePort();
  const baseUrl = `http://127.0.0.1:${appPort}`;
  const manifest = loadActionManifest();
  const actionIds = new Map(
    Object.entries(manifest).map(([id, entry]) => [entry.exportedName, id])
  );

  const nextBin = path.join(REPO_ROOT, "node_modules", ".bin", "next");
  const child = spawn(
    nextBin,
    ["start", "-H", "127.0.0.1", "-p", String(appPort)],
    {
      cwd: REPO_ROOT,
      detached: true,
      env: appEnvFor({
        appPort,
        blockExternal: true,
        dbName: suiteDbName,
        extraEnv,
        proxyUrl: proxy.url,
      }),
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let logs = "";
  child.stdout.on("data", (chunk) => {
    logs += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    logs += chunk.toString();
  });

  const stopChild = async () => {
    if (child.exitCode !== null) {
      return;
    }
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      return;
    }
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          // Process already exited.
        }
        resolve();
      }, 4000);
      child.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  };

  try {
    await waitForServer(baseUrl, child, () => logs);
  } catch (error) {
    await stopChild();
    await proxy.close();
    await pool.end();
    await dropSuiteDatabase(baseDbUrl, suiteDbName).catch(() => undefined);
    throw error;
  }

  return {
    actionNames: [...actionIds.keys()],
    baseUrl,

    async callAction(
      name,
      args = [],
      { headers = {}, path: routePath = "/orc-machine", role = "admin" } = {}
    ) {
      const id = actionIds.get(name);
      if (!id) {
        throw new Error(`Server Action "${name}" not found in build manifest.`);
      }
      const res = await fetch(`${baseUrl}${routePath}`, {
        body: JSON.stringify(args),
        headers: {
          accept: "text/x-component",
          "content-type": "text/plain;charset=UTF-8",
          "next-action": id,
          origin: baseUrl,
          ...cookieHeaderFor(role),
          ...headers,
        },
        method: "POST",
      });
      return parseFlightReply(res.status, await res.text());
    },

    async callFormAction(
      name,
      fields,
      { path: routePath = "/admin", role = "admin" } = {}
    ) {
      const id = actionIds.get(name);
      if (!id) {
        throw new Error(`Server Action "${name}" not found in build manifest.`);
      }
      const form = new FormData();
      // Matches React 19.3 Flight FormData encoding: referenced _1_<field> entries
      // must precede root arg list "0" ([$prevState, "$K1"]) for streaming decode.
      for (const [key, value] of Object.entries(fields)) {
        form.append(`_1_${key}`, String(value));
      }
      form.append("0", JSON.stringify([{}, "$K1"]));
      const res = await fetch(`${baseUrl}${routePath}`, {
        body: form,
        headers: {
          accept: "text/x-component",
          "next-action": id,
          origin: baseUrl,
          ...cookieHeaderFor(role),
        },
        method: "POST",
      });
      return parseFlightReply(res.status, await res.text());
    },

    async close() {
      await stopChild();
      await proxy.close();
      await pool.end();
      await dropSuiteDatabase(baseDbUrl, suiteDbName).catch(() => undefined);
    },

    fetchPath(
      routePath,
      {
        headers = {},
        method = "GET",
        body,
        redirect = "manual",
        role = null,
      } = {}
    ) {
      return fetch(`${baseUrl}${routePath}`, {
        body,
        headers: {
          ...cookieHeaderFor(role),
          ...headers,
        },
        method,
        redirect,
      });
    },

    getLogs() {
      return logs;
    },

    pool,

    async query(sqlText, params) {
      const result = await pool.query(sqlText, params);
      return result.rows;
    },

    suiteDbName,
  };
}
