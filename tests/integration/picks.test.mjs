import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { createSuiteApp } from "../harness/app.mjs";
import { readQueueState, seedQueue } from "../harness/db.mjs";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ALREADY_UNDONE_RE = /already undone/;
const ARCHIVED_RE = /archived/;
const MISSING_TABLE_RE = /does not exist yet/;

describe("picks lifecycle, concurrency, retry, and fairness", () => {
  let app;

  const pick = (seenId = null, requestId = randomUUID(), role = "admin") =>
    app.callAction("startPick", [requestId, seenId], { role });

  const reveal = (id, role = "admin") =>
    app.callAction("markRevealed", [id], { role });

  const undo = (id, action, reason, role = "admin") =>
    app.callAction(
      "voidPick",
      reason === undefined ? [id, action] : [id, action, reason],
      { role }
    );

  const archiveReady = async (allowNoPicks = false, duringEpisode = null) => {
    await app.pool.query(
      "UPDATE picks SET revealed_at = revealed_at - interval '31 seconds' WHERE revealed_at IS NOT NULL"
    );
    return app.callAction("archiveStreamProjects", [
      allowNoPicks,
      duringEpisode,
    ]);
  };

  before(async () => {
    app = await createSuiteApp("picks");
  });

  after(async () => {
    await app?.close();
  });

  it("validates inputs, enforces one open pick, handles reveal and undo, and drains without repeats", async () => {
    await seedQueue(app.pool, 5);

    for (const [args, label] of [
      [["not-a-uuid", null], "bad request id"],
      [[randomUUID(), "not-a-uuid"], "bad seen id"],
      [[{}, []], "wrong argument types"],
    ]) {
      const result = await app.callAction("startPick", args);
      assert.equal(result.status, "error", label);
    }
    assert.equal(
      (await app.callAction("voidPick", [randomUUID(), "delete"])).status,
      "error"
    );
    assert.equal((await readQueueState(app.pool)).picks, 0);

    // First pick, idempotent replay, second tab recovery, and advancing to next pick
    const requestId = randomUUID();
    const first = await pick(null, requestId);
    assert.equal(first.status, "picked");
    assert.equal(first.recovered, false);
    assert.equal(first.previews.length, 4);
    assert.equal(first.previews.includes(first.pick.project.name), false);

    const [pickRow] = await app.query("SELECT * FROM picks");
    assert.equal(pickRow.pool_size, 5);
    assert.equal(pickRow.tickets_total, 5);
    assert.ok(pickRow.ticket >= 0 && pickRow.ticket < 5);
    assert.equal(pickRow.rules_version, "equal-v1");
    assert.equal(pickRow.picked_by, "test-admin");
    assert.deepEqual(Object.keys(pickRow.project).sort(), [
      "description",
      "githubRepoUrl",
      "id",
      "name",
      "xHandle",
    ]);

    const sameRequest = await pick(null, requestId);
    assert.equal(sameRequest.status, "picked");
    assert.equal(sameRequest.pick.id, first.pick.id);
    assert.equal(sameRequest.recovered, false);

    const otherTab = await pick(null);
    assert.equal(otherTab.status, "picked");
    assert.equal(otherTab.pick.id, first.pick.id);
    assert.equal(otherTab.recovered, true);
    assert.equal((await app.callAction("getOpenPick")).id, first.pick.id);

    const second = await pick(first.pick.id);
    assert.equal(second.status, "picked");
    assert.notEqual(second.pick.id, first.pick.id);
    assert.equal(second.recovered, false);
    assert.equal((await readQueueState(app.pool)).open, 1);

    // markRevealed is idempotent and keeps the first timestamp
    assert.equal((await reveal(second.pick.id)).status, "saved");
    const [{ revealed_at: firstRevealTime }] = await app.query(
      "SELECT revealed_at FROM picks WHERE id = $1",
      [second.pick.id]
    );
    assert.equal((await reveal(second.pick.id)).status, "saved");
    const [{ revealed_at: secondRevealTime }] = await app.query(
      "SELECT revealed_at FROM picks WHERE id = $1",
      [second.pick.id]
    );
    assert.equal(firstRevealTime.getTime(), secondRevealTime.getTime());

    // Undo: put_back returns to pool; discard stays out and cannot be switched
    assert.equal(
      (await undo(first.pick.id, "put_back", "  oops ")).status,
      "voided"
    );
    const [{ deleted_at: backInPool }] = await app.query(
      "SELECT deleted_at FROM projects WHERE id = $1",
      [first.pick.project.id]
    );
    assert.equal(backInPool, null);
    const [{ void_reason: reason }] = await app.query(
      "SELECT void_reason FROM picks WHERE id = $1",
      [first.pick.id]
    );
    assert.equal(reason, "oops");

    assert.equal((await undo(second.pick.id, "discard")).status, "voided");
    const [{ deleted_at: staysOut }] = await app.query(
      "SELECT deleted_at FROM projects WHERE id = $1",
      [second.pick.project.id]
    );
    assert.notEqual(staysOut, null);
    assert.equal((await undo(second.pick.id, "put_back")).status, "gone");

    const revealDiscarded = await reveal(second.pick.id);
    assert.equal(revealDiscarded.status, "gone");
    assert.match(revealDiscarded.message, ALREADY_UNDONE_RE);
    assert.equal((await reveal(first.pick.id)).status, "gone");
    assert.equal((await reveal(randomUUID())).status, "gone");
    assert.equal((await reveal("not-a-uuid")).status, "error");
    assert.equal((await pick(null, requestId)).status, "gone");

    // Drain remaining 4 projects with no repeats and never drawing the discarded one
    const drawn = new Set();
    let lastId = null;
    while (true) {
      const next = await pick(lastId);
      if (next.status === "empty") {
        break;
      }
      assert.equal(next.status, "picked");
      assert.equal(drawn.has(next.pick.project.id), false);
      assert.notEqual(next.pick.project.id, second.pick.project.id);
      drawn.add(next.pick.project.id);
      lastId = next.pick.id;
    }
    assert.equal(drawn.size, 4);
    assert.equal((await readQueueState(app.pool)).open, 0);

    // Last single project recovers instead of saying empty; reset projects are never drawn
    await seedQueue(app.pool, 1);
    const only = await pick();
    const recoveredOnly = await pick();
    assert.equal(recoveredOnly.status, "picked");
    assert.equal(recoveredOnly.recovered, true);
    assert.equal(recoveredOnly.pick.id, only.pick.id);

    await app.pool.query(
      "UPDATE projects SET reset_date = now(), deleted_at = NULL; TRUNCATE picks"
    );
    assert.equal((await pick()).status, "empty");
  });

  it("handles retries after lost answers across two tabs without drawing extras", async () => {
    const pressLost = async (seenId = null) => {
      const reqId = randomUUID();
      const lost = await pick(seenId, reqId);
      return { lost, reqId, seenId };
    };
    const retry = (attempt) => pick(attempt.seenId, attempt.reqId);
    const addMoreProjects = () =>
      app.pool.query(
        "INSERT INTO projects (name, description, github_repo_url) SELECT 'New ' || i, 'd', 'https://github.com/toy-drop-sample/new-' || i FROM generate_series(1, 5) AS i"
      );

    // Own pick kept in another tab, then archived
    await seedQueue(app.pool, 6);
    const own = await pressLost();
    assert.equal(own.lost.status, "picked");
    await reveal(own.lost.pick.id);

    const sameAfterKeep = await retry(own);
    assert.equal(sameAfterKeep.status, "picked");
    assert.equal(sameAfterKeep.pick.id, own.lost.pick.id);
    assert.equal((await readQueueState(app.pool)).picks, 1);

    assert.equal((await archiveReady()).status, "archived");
    await addMoreProjects();
    const afterArchive = await retry(own);
    assert.equal(afterArchive.status, "gone");
    assert.match(afterArchive.message, ARCHIVED_RE);
    assert.equal((await readQueueState(app.pool)).picks, 1);

    // Lost answer was another tab's open pick: kept, put back, discarded, or archived
    const cases = [
      ["kept", (id) => reveal(id), "same"],
      ["put back", (id) => undo(id, "put_back"), "undone"],
      ["discarded", (id) => undo(id, "discard"), "undone"],
      [
        "archived",
        async (id) => {
          await reveal(id);
          await archiveReady();
          await addMoreProjects();
        },
        "archived",
      ],
    ];
    for (const [label, act, expected] of cases) {
      await seedQueue(app.pool, 6);
      const openPick = (await pick()).pick;
      const lostTab = await pressLost();
      assert.equal(lostTab.lost.pick.id, openPick.id);
      await act(openPick.id);
      const retried = await retry(lostTab);
      assert.equal((await readQueueState(app.pool)).picks, 1, label);
      if (expected === "same") {
        assert.equal(retried.status, "picked", label);
        assert.equal(retried.pick.id, openPick.id, label);
      } else {
        assert.equal(retried.status, "gone", label);
        assert.ok(retried.message.includes(expected), label);
      }
    }

    // Other tab moved on to a second pick: retry still returns the first and keeps second open
    await seedQueue(app.pool, 8);
    const p0 = (await pick()).pick;
    const lostForP0 = await pressLost();
    await reveal(p0.id);
    const p1 = (await pick()).pick;
    const retriedP0 = await retry(lostForP0);
    assert.equal(retriedP0.status, "picked");
    assert.equal(retriedP0.pick.id, p0.id);
    assert.equal((await readQueueState(app.pool)).picks, 2);
    assert.equal((await app.callAction("getOpenPick")).id, p1.id);

    // First press never reached the server: retry draws a new pick even right after a close/undo/archive
    for (const [label, act] of [
      ["revealed", (id) => reveal(id)],
      ["put back", (id) => undo(id, "put_back")],
      ["discarded", (id) => undo(id, "discard")],
      [
        "archived",
        async (id) => {
          await reveal(id);
          await archiveReady();
          await addMoreProjects();
        },
      ],
    ]) {
      await seedQueue(app.pool, 6);
      const prior = (await pick()).pick;
      await act(prior.id);
      const neverArrived = { reqId: randomUUID(), seenId: null };
      const drawn = await retry(neverArrived);
      assert.equal(drawn.status, "picked", label);
      assert.notEqual(drawn.pick.id, prior.id, label);
      assert.equal((await readQueueState(app.pool)).picks, 2, label);
    }

    // Concurrent two-tab press with one answer lost, plus concurrent retries
    for (let round = 0; round < 12; round += 1) {
      await seedQueue(app.pool, 6);
      const otherReqId = randomUUID();
      const [mine, theirs] = await Promise.all([
        pressLost(),
        wait(round % 5).then(() => pick(null, otherReqId)),
      ]);
      await reveal(theirs.pick.id);
      const retried = await retry(mine);
      assert.equal(retried.status, "picked");
      assert.equal(retried.pick.id, theirs.pick.id);
      assert.equal((await readQueueState(app.pool)).picks, 1);
    }

    for (let round = 0; round < 10; round += 1) {
      await seedQueue(app.pool, 6);
      const p = (await pick()).pick;
      const t1 = await pressLost();
      const t2 = await pressLost();
      await reveal(p.id);
      await Promise.all([retry(t1), retry(t2), retry(t1)]);
      assert.equal((await readQueueState(app.pool)).picks, 1);
    }
  });

  it("serializes concurrent picks and advisory-lock races, rolls back on DB failure, and handles missing table", async () => {
    // 15 rounds of 6 concurrent distinct requests -> exactly 1 pick, 1 non-recovered
    for (let round = 0; round < 15; round += 1) {
      await seedQueue(app.pool, 6);
      const results = await Promise.all(
        Array.from({ length: 6 }, () => pick())
      );
      const st = await readQueueState(app.pool);
      assert.equal(new Set(results.map((r) => r.pick?.id)).size, 1);
      assert.equal(st.picks, 1);
      assert.equal(st.pool, 5);
      assert.equal(results.filter((r) => !r.recovered).length, 1);
    }

    // 15 rounds of 6 concurrent identical requestIds -> 1 pick, none marked recovered
    for (let round = 0; round < 15; round += 1) {
      await seedQueue(app.pool, 6);
      const reqId = randomUUID();
      const results = await Promise.all(
        Array.from({ length: 6 }, () => pick(null, reqId))
      );
      assert.equal(new Set(results.map((r) => r.pick?.id)).size, 1);
      assert.equal(
        results.some((r) => r.recovered),
        false
      );
      assert.equal((await readQueueState(app.pool)).pool, 5);
    }

    // Fixed-order lock races using pg_advisory_xact_lock(72001)
    const holdLock = async (sqlText, action) => {
      const client = await app.pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(72001)");
        await client.query(sqlText);
        const pending = action();
        await wait(150);
        await client.query("COMMIT");
        return await pending;
      } finally {
        client.release();
      }
    };

    const insertHeldPick = `
      WITH winner AS (
        UPDATE projects SET deleted_at = now()
        WHERE id = (SELECT id FROM projects WHERE deleted_at IS NULL LIMIT 1)
        RETURNING id
      )
      INSERT INTO picks (request_id, project_id, project, pool_size, ticket, tickets_total, rules_version, picked_by)
      SELECT gen_random_uuid(), id, '{"name":"Held Pick"}', 1, 0, 1, 'equal-v1', 'test-admin'
      FROM winner
    `;
    await seedQueue(app.pool, 5);
    const behindPick = await holdLock(insertHeldPick, () => pick());
    assert.equal(behindPick.status, "picked");
    assert.equal(behindPick.recovered, true);
    assert.equal(behindPick.pick.project.name, "Held Pick");
    assert.equal((await readQueueState(app.pool)).picks, 1);

    await seedQueue(app.pool, 5);
    const behindArchive = await holdLock("DELETE FROM projects", () => pick());
    assert.equal(behindArchive.status, "empty");
    assert.equal((await readQueueState(app.pool)).picks, 0);

    // Forced DB failure on picks insert loses no project
    await seedQueue(app.pool, 4);
    await app.pool.query(
      "CREATE OR REPLACE FUNCTION test_boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced'; END $$; CREATE TRIGGER test_boom BEFORE INSERT ON picks FOR EACH ROW EXECUTE FUNCTION test_boom()"
    );
    try {
      const failed = await pick();
      assert.equal(failed.status, "error");
      assert.equal((await readQueueState(app.pool)).pool, 4);
    } finally {
      await app.pool.query("DROP TRIGGER IF EXISTS test_boom ON picks");
    }

    // Missing picks table: clear message, getOpenPick returns null, public pages stay 200
    await seedQueue(app.pool, 4, { picked: 1 });
    await app.pool.query("ALTER TABLE picks RENAME TO picks_temp_missing");
    try {
      for (const [actionName, actionArgs] of [
        ["startPick", [randomUUID(), null]],
        ["markRevealed", [randomUUID()]],
        ["voidPick", [randomUUID(), "discard"]],
      ]) {
        const res = await app.callAction(actionName, actionArgs);
        assert.equal(res.status, "error", actionName);
        assert.match(res.message, MISSING_TABLE_RE, actionName);
      }
      assert.equal(await app.callAction("getOpenPick"), null);
      for (const route of ["/", "/stats", "/orc-machine"]) {
        const res = await app.fetchPath(route);
        assert.equal(res.status, 200, route);
      }
    } finally {
      await app.pool.query("ALTER TABLE picks_temp_missing RENAME TO picks");
    }
  });

  it("draws uniformly across the pool", async () => {
    const bucketCount = 5;
    const totalDraws = 250;
    const expectedPerBucket = totalDraws / bucketCount;
    const limit = 23.5;

    const measureDraws = async () => {
      await seedQueue(app.pool, bucketCount);
      const tally = new Map();
      for (let i = 0; i < totalDraws; i += 1) {
        const drawn = await pick();
        assert.equal(drawn.status, "picked");
        const { name } = drawn.pick.project;
        tally.set(name, (tally.get(name) ?? 0) + 1);
        assert.equal((await undo(drawn.pick.id, "put_back")).status, "voided");
      }
      const chiSquare = [...tally.values()].reduce(
        (sum, count) =>
          sum + (count - expectedPerBucket) ** 2 / expectedPerBucket,
        0
      );
      return { chiSquare, tally };
    };

    // df=4, p < 1e-4 at 23.5; repeating once on an over-limit roll drops false
    // positives to ~1e-8 while any real skew fails both runs.
    const first = await measureDraws();
    assert.equal(first.tally.size, bucketCount);
    if (first.chiSquare >= limit) {
      const second = await measureDraws();
      assert.equal(second.tally.size, bucketCount);
      assert.ok(
        second.chiSquare < limit,
        `Expected uniform draws on retry too (chi2=${first.chiSquare.toFixed(1)}, ${second.chiSquare.toFixed(1)}, limit ${limit})`
      );
    }
  });
});
