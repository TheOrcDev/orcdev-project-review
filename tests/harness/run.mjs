#!/usr/bin/env node
/**
 * Single entrypoint for local and CI test runs.
 *
 * Modes:
 *   node tests/harness/run.mjs                 -> unit + build + integration
 *   node tests/harness/run.mjs --unit          -> unit tests only (no DB)
 *   node tests/harness/run.mjs --integration   -> build (unless SKIP_BUILD=1) + integration
 *   node tests/harness/run.mjs --suite picks   -> single integration suite
 *
 * When TEST_DATABASE_URL is set (e.g. GitHub Actions Postgres service), validates
 * that it is a local throwaway `toydrop_test*` database and uses it.
 * When unset locally, starts a throwaway postgres:17-alpine Docker container on a
 * free loopback port and removes it on exit.
 */

import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { getSchemaSql, REPO_ROOT, resetBaseDatabase } from "./db.mjs";
import { appEnvFor } from "./env.mjs";
import {
  ALLOWED_DB_PREFIX,
  assertThrowawayConnection,
  validateThrowawayDatabaseUrl,
} from "./guard.mjs";
import { startSqlProxy } from "./proxy.mjs";

const args = process.argv.slice(2);
const unitOnly = args.includes("--unit");
const integrationOnly = args.includes("--integration");
const suiteIdx = args.indexOf("--suite");
const selectedSuite = suiteIdx >= 0 ? args[suiteIdx + 1] : null;
const skipBuild =
  process.env.SKIP_BUILD === "1" || args.includes("--skip-build");

function tryBindPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => {
      server.close(() => resolve(true));
    });
  });
}

async function findFreeDockerPort() {
  // Stay below Linux's ephemeral outgoing port range (32768+) and clear of local test-rig ports.
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const candidate = 26_000 + Math.floor(Math.random() * 4000);
    if (await tryBindPort(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    "Could not find a free loopback port for throwaway Postgres."
  );
}

function runCommand(bin, cmdArgs, env, cwd = REPO_ROOT) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, cmdArgs, {
      cwd,
      env,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            `${bin} ${cmdArgs.join(" ")} failed (${signal ?? `exit ${code}`})`
          )
        );
      }
    });
  });
}

async function runUnitTests() {
  const unitDir = path.join(REPO_ROOT, "tests", "unit");
  const files = readdirSync(unitDir)
    .filter((name) => name.endsWith(".test.mts") || name.endsWith(".test.mjs"))
    .sort()
    .map((name) => path.join(unitDir, name));

  if (files.length === 0) {
    throw new Error("No unit test files found in tests/unit.");
  }

  const tsxLoader = path.join(
    REPO_ROOT,
    "node_modules",
    "tsx",
    "dist",
    "loader.mjs"
  );
  await runCommand(
    process.execPath,
    ["--test", "--conditions=react-server", "--import", tsxLoader, ...files],
    {
      ...process.env,
      // Pure unit tests never connect to a database; .invalid prevents any accidental resolution.
      DATABASE_URL: "postgres://unit:unit@db.unit.invalid/toydrop_test_unit",
      TSX_TSCONFIG_PATH: path.join(REPO_ROOT, "tsconfig.json"),
    }
  );
}

async function waitForPostgres(pgUrl) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const client = new pg.Client({ connectionString: pgUrl });
    client.on("error", () => undefined);
    try {
      // Sequential readiness polling while throwaway Postgres boots.
      await client.connect();
      await assertThrowawayConnection(client);
      await client.query("SELECT 1");
      await client.end();
      return;
    } catch {
      await client.end().catch(() => undefined);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Throwaway Postgres did not become ready in time.");
}

async function acquireThrowawayPostgres() {
  if (process.env.TEST_DATABASE_URL) {
    validateThrowawayDatabaseUrl(process.env.TEST_DATABASE_URL);
    await waitForPostgres(process.env.TEST_DATABASE_URL);
    return {
      async stop() {
        // Externally managed (e.g. GitHub Actions service container).
      },
      url: process.env.TEST_DATABASE_URL,
    };
  }

  const port = await findFreeDockerPort();
  const containerName = `toydrop-test-pg-${process.pid}-${Date.now()}`;
  const url = `postgres://postgres:test@127.0.0.1:${port}/${ALLOWED_DB_PREFIX}`;
  validateThrowawayDatabaseUrl(url);

  try {
    execFileSync(
      "docker",
      [
        "run",
        "-d",
        "--rm",
        "--name",
        containerName,
        "-e",
        "POSTGRES_PASSWORD=test",
        "-e",
        `POSTGRES_DB=${ALLOWED_DB_PREFIX}`,
        "-p",
        `127.0.0.1:${port}:5432`,
        "postgres:17-alpine",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
  } catch (error) {
    throw new Error(
      `Could not start a local throwaway Postgres container via Docker (${error.message}). ` +
        `Start Docker or pass TEST_DATABASE_URL=postgres://postgres:test@127.0.0.1:5432/${ALLOWED_DB_PREFIX}.`,
      { cause: error }
    );
  }

  let stopped = false;
  const stop = () => {
    if (stopped) {
      return;
    }
    stopped = true;
    try {
      execFileSync("docker", ["stop", "-t", "1", containerName], {
        stdio: "ignore",
      });
    } catch {
      // Container already stopped.
    }
  };

  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => {
      stop();
      process.exit(130);
    });
  }

  try {
    await waitForPostgres(url);
  } catch (error) {
    stop();
    throw error;
  }

  return { stop, url };
}

async function buildApp(baseDbUrl) {
  const { database } = await resetBaseDatabase(baseDbUrl);
  const proxy = await startSqlProxy(baseDbUrl);
  try {
    const nextBin = path.join(REPO_ROOT, "node_modules", ".bin", "next");
    await runCommand(
      nextBin,
      ["build"],
      appEnvFor({
        appPort: 3000,
        // Allow next/font/google during build; runtime tests set blockExternal: true.
        blockExternal: false,
        dbName: database,
        proxyUrl: proxy.url,
      })
    );
  } finally {
    await proxy.close();
  }
}

async function runIntegrationSuites(baseDbUrl) {
  const intDir = path.join(REPO_ROOT, "tests", "integration");
  let files = readdirSync(intDir)
    .filter((name) => name.endsWith(".test.mjs"))
    .sort();

  if (selectedSuite) {
    files = files.filter(
      (name) => name === `${selectedSuite}.test.mjs` || name === selectedSuite
    );
    if (files.length === 0) {
      throw new Error(`No integration suite matched "${selectedSuite}".`);
    }
  }

  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "toydrop-test-schema-"));
  const schemaFile = path.join(tmpDir, "schema.sql");
  writeFileSync(schemaFile, getSchemaSql(), "utf8");

  const concurrency = Math.max(
    1,
    Number(process.env.TEST_CONCURRENCY ?? (process.env.CI ? 5 : 3))
  );

  try {
    if (!skipBuild) {
      await buildApp(baseDbUrl);
    }

    await runCommand(
      process.execPath,
      [
        "--test",
        `--test-concurrency=${concurrency}`,
        ...files.map((name) => path.join(intDir, name)),
      ],
      {
        ...process.env,
        TEST_DATABASE_URL: baseDbUrl,
        TEST_SCHEMA_SQL_FILE: schemaFile,
      }
    );
  } finally {
    rmSync(tmpDir, { force: true, recursive: true });
  }
}

async function main() {
  const start = Date.now();

  if (!(integrationOnly || selectedSuite)) {
    await runUnitTests();
  }

  if (!unitOnly) {
    const pgInstance = await acquireThrowawayPostgres();
    try {
      await runIntegrationSuites(pgInstance.url);
    } finally {
      await pgInstance.stop();
    }
  }

  const seconds = ((Date.now() - start) / 1000).toFixed(1);
  process.stdout.write(`\nAll requested tests passed in ${seconds}s.\n`);
}

main().catch((error) => {
  process.stderr.write(`${error?.stack ?? error}\n`);
  process.exit(1);
});
