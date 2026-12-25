import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { createSuiteApp } from "../harness/app.mjs";
import { readQueueState, seedQueue } from "../harness/db.mjs";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const WAIT_SECONDS_RE = /Try again in \d+ seconds?\./;

describe("archiving stream projects", () => {
  let app;

  const pick = (seenId = null, requestId = randomUUID()) =>
    app.callAction("startPick", [requestId, seenId]);

  const reveal = (id) => app.callAction("markRevealed", [id]);

  const undo = (id, action) => app.callAction("voidPick", [id, action]);

  const ageReveals = (seconds = 31) =>
    app.pool.query(
      `UPDATE picks SET revealed_at = now() - interval '${seconds} seconds' WHERE revealed_at IS NOT NULL`
    );

  const archive = async (
    allowNoPicks = false,
    duringEpisode = null,
    { skipWait = true } = {}
  ) => {
    if (skipWait) {
      await ageReveals();
    }
    return app.callAction("archiveStreamProjects", [
      allowNoPicks,
      duringEpisode,
    ]);
  };

  before(async () => {
    app = await createSuiteApp("archive");
  });

  after(async () => {
    await app?.close();
  });

  it("archives picked projects into the next episode, excludes discarded ones, and guards edge states", async () => {
    await seedQueue(app.pool, 5, { episodes: 7 });

    // Pick 1, keep it; pick 2, discard it; pick 3, keep it
    const p1 = (await pick()).pick;
    await reveal(p1.id);
    const p2 = (await pick(p1.id)).pick;
    await undo(p2.id, "discard");
    const p3 = (await pick()).pick;

    // Open pick blocks archiving
    const blockedByOpen = await archive(true);
    assert.equal(blockedByOpen.status, "open_pick");
    assert.equal((await readQueueState(app.pool)).total, 5);

    await reveal(p3.id);

    // Live episode blocks archiving unless duringEpisode matches
    await app.pool.query("DELETE FROM episodes");
    await app.pool.query(
      "INSERT INTO episodes (number, status, starts_at) VALUES (8, 'live', now())"
    );
    const blockedByLive = await archive(false, null);
    assert.deepEqual(blockedByLive, { episode: 8, status: "live" });
    assert.equal((await readQueueState(app.pool)).total, 5);

    const wrongEpisode = await archive(false, 9);
    assert.deepEqual(wrongEpisode, { episode: 8, status: "live" });

    // Archiving with matching live episode succeeds and leaves episode live
    const archived = await archive(false, 8);
    assert.deepEqual(archived, { archived: 2, episode: 8, status: "archived" });
    assert.deepEqual(await readQueueState(app.pool), {
      open: 0,
      picks: 3,
      pool: 0,
      previous: 5,
      reviewed: 2,
      total: 0,
    });

    const [stamped] = await app.query(`
      SELECT
        count(*)::int AS archived_count,
        count(episode_number)::int AS episode_stamped,
        count(*) FILTER (WHERE voided_at IS NOT NULL AND episode_number IS NOT NULL)::int AS voided_with_episode
      FROM picks
      WHERE archived_at IS NOT NULL
    `);
    assert.deepEqual(stamped, {
      archived_count: 3,
      episode_stamped: 2,
      voided_with_episode: 0,
    });

    const [{ status: episodeStatus }] = await app.query(
      "SELECT status FROM episodes WHERE number = 8"
    );
    assert.equal(episodeStatus, "live");

    // Cannot undo after archiving; re-saving revealed on archived pick still succeeds
    assert.equal((await undo(p3.id, "put_back")).status, "gone");
    assert.equal((await reveal(p3.id)).status, "saved");
    assert.equal((await archive(true, 8)).status, "empty");

    await app.pool.query("DELETE FROM episodes");

    // Pre-release picked rows (deleted_at without picks rows) still archive
    await seedQueue(app.pool, 6, { episodes: 7, picked: 2 });
    assert.deepEqual(await archive(), {
      archived: 2,
      episode: 8,
      status: "archived",
    });

    // No picks asks for confirmation before emptying queue
    await seedQueue(app.pool, 3, { episodes: 7 });
    assert.deepEqual(await archive(), { queued: 3, status: "no_picks" });
    assert.equal((await readQueueState(app.pool)).total, 3);
    assert.deepEqual(await archive(true), {
      archived: 0,
      episode: null,
      status: "archived",
    });
    assert.equal((await readQueueState(app.pool)).previous, 3);

    // First episode starts at 1 when reviewed_projects is empty
    await seedQueue(app.pool, 3, { episodes: 0, picked: 1 });
    assert.equal((await archive()).episode, 1);
  });

  it("waits 30 seconds after the newest reveal before archiving, without blocking unrelated states", async () => {
    await app.pool.query("DELETE FROM episodes");

    // Archiving immediately after reveal is refused with remaining seconds, changing nothing
    await seedQueue(app.pool, 6, { episodes: 25 });
    const p1 = (await pick()).pick;
    await reveal(p1.id);

    const tooSoon = await archive(false, null, { skipWait: false });
    assert.equal(tooSoon.status, "error");
    assert.match(tooSoon.message, WAIT_SECONDS_RE);
    assert.equal((await readQueueState(app.pool)).total, 6);

    // Halfway through the 30-second delay (15 s left): still waits with plenty of timing room
    await ageReveals(15);
    const stillWaiting = await archive(false, null, { skipWait: false });
    assert.equal(stillWaiting.status, "error");
    assert.match(stillWaiting.message, WAIT_SECONDS_RE);
    assert.equal((await readQueueState(app.pool)).total, 6);

    // After 30 seconds: archives normally
    await ageReveals(31);
    const ready = await archive(false, null, { skipWait: false });
    assert.deepEqual(ready, { archived: 1, episode: 26, status: "archived" });
    assert.equal((await readQueueState(app.pool)).total, 0);

    // Two picks: the newest reveal determines the wait
    await seedQueue(app.pool, 6, { episodes: 25 });
    const oldPick = (await pick()).pick;
    await reveal(oldPick.id);
    await ageReveals(600);
    const newerPick = (await pick(oldPick.id)).pick;
    await reveal(newerPick.id);
    assert.equal(
      (await archive(false, null, { skipWait: false })).status,
      "error"
    );
    assert.equal((await readQueueState(app.pool)).total, 6);

    // A newest pick that was put back does not impose a wait
    await undo(newerPick.id, "put_back");
    const afterPutBack = await archive(false, null, { skipWait: false });
    assert.deepEqual(afterPutBack, {
      archived: 1,
      episode: 26,
      status: "archived",
    });

    // open_pick, empty, and no_picks still take precedence without waiting
    await seedQueue(app.pool, 6, { episodes: 25 });
    await pick();
    assert.equal(
      (await archive(false, null, { skipWait: false })).status,
      "open_pick"
    );

    await seedQueue(app.pool, 0, { episodes: 25 });
    assert.equal(
      (await archive(false, null, { skipWait: false })).status,
      "empty"
    );

    await seedQueue(app.pool, 3, { episodes: 25 });
    assert.equal(
      (await archive(false, null, { skipWait: false })).status,
      "no_picks"
    );
    assert.deepEqual(await archive(true, null, { skipWait: false }), {
      archived: 0,
      episode: null,
      status: "archived",
    });
  });

  it("rolls back completely on forced database failures on every touched table", async () => {
    await app.pool.query("DELETE FROM episodes");
    await app.pool.query(
      "CREATE OR REPLACE FUNCTION test_archive_boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced archive failure'; END $$"
    );

    const targets = [
      ["reviewed_projects", "INSERT"],
      ["previously_submitted_projects", "INSERT"],
      ["picks", "UPDATE"],
      ["projects", "DELETE"],
    ];

    for (const [table, op] of targets) {
      await seedQueue(app.pool, 4, { episodes: 7, picked: 1 });
      await app.pool.query(
        "INSERT INTO picks (request_id, project_id, project, pool_size, ticket, tickets_total, rules_version, picked_by, revealed_at) VALUES (gen_random_uuid(), gen_random_uuid(), '{}', 1, 0, 1, 'equal-v1', 'test-admin', now() - interval '1 minute')"
      );
      await app.pool.query(
        `CREATE TRIGGER test_archive_boom BEFORE ${op} ON ${table} FOR EACH ROW EXECUTE FUNCTION test_archive_boom()`
      );
      try {
        const beforeState = await readQueueState(app.pool);
        // Pick already has revealed_at 1 minute ago; skipWait=false avoids firing the picks UPDATE trigger outside the action.
        const result = await archive(false, null, { skipWait: false });
        assert.equal(result.status, "error", `table ${table}`);
        assert.deepEqual(
          await readQueueState(app.pool),
          beforeState,
          `table ${table}`
        );
      } finally {
        await app.pool.query(
          `DROP TRIGGER IF EXISTS test_archive_boom ON ${table}`
        );
      }
    }
  });

  it("serializes pick-vs-archive races and mixed concurrent mutations cleanly", async () => {
    await app.pool.query("DELETE FROM episodes");

    // Fixed-order lock race: archive waiting behind a pick sees the open pick
    await seedQueue(app.pool, 5, { episodes: 7, picked: 1 });
    const client = await app.pool.connect();
    let behindPick;
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(72001)");
      await client.query(`
        WITH winner AS (
          UPDATE projects SET deleted_at = now()
          WHERE id = (SELECT id FROM projects WHERE deleted_at IS NULL LIMIT 1)
          RETURNING id
        )
        INSERT INTO picks (request_id, project_id, project, pool_size, ticket, tickets_total, rules_version, picked_by)
        SELECT gen_random_uuid(), id, '{"name":"Held"}', 1, 0, 1, 'equal-v1', 'test-admin'
        FROM winner
      `);
      const pending = archive(false, null, { skipWait: false });
      await wait(150);
      await client.query("COMMIT");
      behindPick = await pending;
    } finally {
      client.release();
    }
    assert.equal(behindPick.status, "open_pick");
    assert.equal((await readQueueState(app.pool)).total, 5);

    // 20 rounds of pick racing against archive
    for (let round = 0; round < 20; round += 1) {
      await seedQueue(app.pool, 6, { episodes: 7, picked: 2 });
      const [pickRes, archRes] = await Promise.all([
        wait(round % 6).then(() => pick()),
        wait((round + 3) % 6).then(() =>
          archive(false, null, { skipWait: false })
        ),
      ]);
      const st = await readQueueState(app.pool);
      if (archRes.status === "open_pick") {
        assert.equal(pickRes.status, "picked");
        assert.equal(st.total, 6);
        assert.equal(st.open, 1);
      } else {
        assert.equal(archRes.status, "archived");
        assert.equal(pickRes.status, "empty");
        assert.equal(st.total, 0);
        assert.equal(st.reviewed, 2);
        assert.equal(st.picks, 0);
        assert.equal(st.previous, 6);
      }
    }

    // 15 rounds of undo, reveal, next pick, and archive firing together
    for (let round = 0; round < 15; round += 1) {
      await seedQueue(app.pool, 6, { episodes: 7 });
      const p0 = (await pick()).pick;
      await Promise.all([
        undo(p0.id, "put_back"),
        reveal(p0.id),
        pick(p0.id),
        archive(false, null, { skipWait: false }),
      ]);
      const st = await readQueueState(app.pool);
      const [{ orphaned }] = await app.query(`
        SELECT count(*)::int AS orphaned
        FROM projects p
        WHERE deleted_at IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM picks k WHERE k.project_id = p.id AND voided_at IS NULL
          )
      `);
      assert.ok(st.open <= 1, `at most one open pick (got ${st.open})`);
      if (st.total > 0) {
        assert.equal(orphaned, 0, "no orphaned deleted projects");
      } else {
        assert.equal(
          st.previous,
          6,
          "archived all 6 to previously_submitted_projects"
        );
      }
    }
  });
});
