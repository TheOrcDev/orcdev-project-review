import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSuiteDatabaseUrl,
  validateThrowawayDatabaseUrl,
} from "../harness/guard.mjs";

const REFUSING_RE = /Refusing to run tests/;

describe("throwaway database guard", () => {
  it("accepts local loopback Postgres URLs using the toydrop_test prefix", () => {
    const base = validateThrowawayDatabaseUrl(
      "postgres://postgres:test@127.0.0.1:5432/toydrop_test"
    );
    assert.equal(base.host, "127.0.0.1");
    assert.equal(base.database, "toydrop_test");
    assert.equal(base.port, 5432);

    const suite = validateThrowawayDatabaseUrl(
      "postgresql://postgres:test@localhost:26543/toydrop_test_picks"
    );
    assert.equal(suite.host, "localhost");
    assert.equal(suite.database, "toydrop_test_picks");
    assert.equal(suite.port, 26_543);
  });

  it("refuses hosted, remote, and non-throwaway database URLs", () => {
    const rejected = [
      "",
      "not-a-url",
      "http://127.0.0.1:5432/toydrop_test",
      "postgres://user:pass@ep-cool-pooler.us-east-2.aws.neon.tech/neondb",
      "postgres://user:pass@ep-cool-pooler.us-east-2.aws.neon.tech/toydrop_test",
      "postgres://user:pass@branch.neon.build/toydrop_test",
      "postgres://user:pass@db.example.com:5432/toydrop_test",
      "postgres://user:pass@10.0.0.5:5432/toydrop_test",
      "postgres://postgres:test@127.0.0.1:5432/postgres",
      "postgres://postgres:test@127.0.0.1:5432/development",
      "postgres://postgres:test@127.0.0.1:5432/toydrop",
      "postgres://postgres:test@127.0.0.1:5432/toydrop_prod",
      "postgres://postgres:test@127.0.0.1:5432/",
      "postgres://postgres:test@127.0.0.1:5432/toydrop_test?host=db.example.com",
      "postgres://postgres:test@127.0.0.1:5432/toydrop_test?port=9999",
      "postgres://postgres:test@127.0.0.1:5432/toydrop_test?sslmode=require",
      "postgres://postgres:test@127.0.0.1:5432/toydrop_test?",
      "postgres://postgres:test@127.0.0.1:5432/toydrop_test#x",
      "postgres://postgres:test@127.0.0.1:5432/toydrop_test?options=endpoint%3Dneon.tech",
    ];

    for (const url of rejected) {
      assert.throws(
        () => validateThrowawayDatabaseUrl(url),
        REFUSING_RE,
        `expected rejection for ${url}`
      );
    }
  });

  it("builds safe per-suite database names and rejects unsafe suite names", () => {
    const url = buildSuiteDatabaseUrl(
      "postgres://postgres:test@127.0.0.1:5432/toydrop_test",
      "picks"
    );
    assert.equal(
      url,
      "postgres://postgres:test@127.0.0.1:5432/toydrop_test_picks"
    );

    for (const badSuite of ["", "Picks", "picks;drop", "../other", "a-b"]) {
      assert.throws(() =>
        buildSuiteDatabaseUrl(
          "postgres://postgres:test@127.0.0.1:5432/toydrop_test",
          badSuite
        )
      );
    }
  });
});
