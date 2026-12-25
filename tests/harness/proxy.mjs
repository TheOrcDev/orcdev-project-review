/**
 * Minimal Neon SQL-over-HTTP proxy backed by a local throwaway Postgres pool.
 * Implements single queries and batch transactions with isolation levels so
 * @neondatabase/serverless exercises the same protocol as production locally.
 */

import http from "node:http";
import pg from "pg";
import {
  assertThrowawayConnection,
  validateThrowawayDatabaseUrl,
} from "./guard.mjs";

const RAW_TYPES = { getTypeParser: () => (value) => value };
const ISOLATION_LEVELS = {
  ReadCommitted: "read committed",
  ReadUncommitted: "read uncommitted",
  RepeatableRead: "repeatable read",
  Serializable: "serializable",
};
const PG_ERROR_FIELDS = [
  "message",
  "severity",
  "code",
  "detail",
  "hint",
  "position",
  "schema",
  "table",
  "column",
  "dataType",
  "constraint",
  "file",
  "line",
  "routine",
];

async function executeQuery(client, { params, query }) {
  const result = await client.query({
    rowMode: "array",
    text: query,
    types: RAW_TYPES,
    values: params,
  });
  return {
    command: result.command,
    fields: result.fields.map((field) => ({
      columnID: field.columnID,
      dataTypeID: field.dataTypeID,
      dataTypeModifier: field.dataTypeModifier,
      dataTypeSize: field.dataTypeSize,
      format: "text",
      name: field.name,
      tableID: field.tableID,
    })),
    rowAsArray: true,
    rowCount: result.rowCount,
    rows: result.rows,
  };
}

async function handleSqlRequest(pool, req, res) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
  }

  const payload = JSON.parse(body);
  const client = await pool.connect();
  let output;
  let status = 200;

  try {
    if (payload.queries) {
      const isolation =
        ISOLATION_LEVELS[req.headers["neon-batch-isolation-level"]];
      const readOnly = req.headers["neon-batch-read-only"] === "true";
      await client.query(
        `BEGIN${isolation ? ` ISOLATION LEVEL ${isolation}` : ""}${readOnly ? " READ ONLY" : ""}`
      );
      const results = [];
      for (const item of payload.queries) {
        // Batch statements must run sequentially inside the transaction.
        results.push(await executeQuery(client, item));
      }
      await client.query("COMMIT");
      output = { results };
    } else {
      output = await executeQuery(client, payload);
    }
  } catch (error) {
    if (payload.queries) {
      await client.query("ROLLBACK").catch(() => undefined);
    }
    status = 400;
    output = Object.fromEntries(
      PG_ERROR_FIELDS.map((key) => [key, error[key]])
    );
  } finally {
    client.release();
  }

  res
    .writeHead(status, { "content-type": "application/json" })
    .end(JSON.stringify(output));
}

export async function startSqlProxy(pgUrl) {
  validateThrowawayDatabaseUrl(pgUrl);
  const pool = new pg.Pool({ connectionString: pgUrl, max: 40 });
  pool.on("error", () => undefined);

  const checkClient = await pool.connect();
  try {
    await assertThrowawayConnection(checkClient);
  } finally {
    checkClient.release();
  }

  const server = http.createServer((req, res) => {
    const { pathname } = new URL(req.url ?? "/", "http://127.0.0.1");
    if (pathname === "/sql" && req.method === "POST") {
      handleSqlRequest(pool, req, res).catch((error) => {
        res
          .writeHead(500, { "content-type": "application/json" })
          .end(JSON.stringify({ message: String(error.message ?? error) }));
      });
      return;
    }
    if (pathname === "/health") {
      res.writeHead(200, { "content-type": "text/plain" }).end("ok");
      return;
    }
    res.writeHead(404).end();
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
    },
    port,
    url: `http://127.0.0.1:${port}`,
  };
}
