import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createSuiteApp } from "../harness/app.mjs";
import { seedQueue } from "../harness/db.mjs";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_MS = 60 * 1000;
const isoOffset = (deltaMs) => new Date(Date.now() + deltaMs).toISOString();

const ANOTHER_LIVE_RE = /Another episode is still live/;
const MISSING_TABLE_RE = /does not exist yet/;

describe("Go live, episode transitions, and stale admin forms", () => {
  let app;

  const saveEpisode = async (
    number,
    startsAt = null,
    overrides = {},
    role = "admin"
  ) => {
    const existing = await app
      .query("SELECT status FROM episodes WHERE number = $1", [number])
      .catch(() => []);
    return app.callAction(
      "saveEpisode",
      [
        {
          number,
          shownStatus: existing[0]?.status ?? "planned",
          startsAt,
          twitchUrl: "",
          xUrl: "",
          youtubeUrl: "",
          ...overrides,
        },
      ],
      { path: "/admin", role }
    );
  };

  const setStatus = (
    number,
    status,
    anyNumber = false,
    details = null,
    role = "admin"
  ) =>
    app.callAction("setEpisodeStatus", [number, status, anyNumber, details], {
      path: "/admin",
      role,
    });

  // Read UTC epoch milliseconds directly from Postgres so assertions do not depend on local timezone.
  const episodeRow = async (number) => {
    const [row] = await app.query(
      `SELECT
        number,
        status,
        (extract(epoch FROM starts_at AT TIME ZONE 'UTC') * 1000)::double precision AS starts_ms,
        youtube_url,
        twitch_url
       FROM episodes
       WHERE number = $1`,
      [number]
    );
    return row ?? null;
  };

  const liveNumber = async () =>
    (await app.query("SELECT number FROM episodes WHERE status = 'live'"))[0]
      ?.number ?? null;

  const nearNow = (epochMs, toleranceMs = 60_000) =>
    typeof epochMs === "number" && Math.abs(epochMs - Date.now()) < toleranceMs;

  before(async () => {
    app = await createSuiteApp("golive");
  });

  after(async () => {
    await app?.close();
  });

  it("checks the next archive episode number before going live and enforces one live stream", async () => {
    await seedQueue(app.pool, 6, { episodes: 25 });
    await app.pool.query("DELETE FROM episodes");

    // Going live with another number than the next archive (26) asks first
    for (const number of [27, 25, 300]) {
      const res = await setStatus(number, "live");
      assert.equal(res.ok, false, `episode ${number}`);
      assert.equal(res.archivesAs, 26, `episode ${number}`);
      assert.equal(await liveNumber(), null);
    }

    // Only strict boolean true overrides the archive number warning
    for (const badOverride of ["yes", 1, null]) {
      const res = await setStatus(29, "live", badOverride);
      assert.equal(res.ok, false, String(badOverride));
    }
    assert.equal(await liveNumber(), null);

    // Matching episode 26 goes live in one press
    assert.equal((await setStatus(26, "live")).ok, true);
    assert.equal(await liveNumber(), 26);

    // A second live episode is refused
    const secondLive = await setStatus(27, "live", true);
    assert.equal(secondLive.ok, false);
    assert.match(secondLive.message, ANOTHER_LIVE_RE);
    assert.equal(await liveNumber(), 26);

    // Pressing live again on the already-live episode succeeds even if archived mid-stream
    await app.pool.query(
      "INSERT INTO reviewed_projects (name, description, github_repo_url, batch) VALUES ('Midstream', 'd', 'https://github.com/toy-drop-sample/mid', 26)"
    );
    assert.equal((await setStatus(26, "live")).ok, true);

    // Ending and planning never ask about archive number
    assert.equal((await setStatus(26, "ended")).ok, true);
    assert.equal((await setStatus(29, "planned")).ok, true);

    // Explicit anyNumber=true allows going live with a different episode number
    assert.equal((await setStatus(29, "live", true)).ok, true);
    assert.equal(await liveNumber(), 29);

    // /api/stream responds with a valid JSON stream signal
    const streamRes = await app.fetchPath("/api/stream");
    assert.equal(streamRes.status, 200);
    const signal = await streamRes.json();
    assert.equal(typeof signal.page, "string");
  });

  it("tracks planned vs real start times across slip, early start, late start, end, and resume", async () => {
    await seedQueue(app.pool, 6, { episodes: 25 });
    await app.pool.query("DELETE FROM episodes");

    // Started early: planned date kept while live, restored on slip, replaced with real start on end
    const nextWeek = isoOffset(7 * DAY_MS);
    const nextWeekMs = Date.parse(nextWeek);
    assert.equal(
      (await saveEpisode(26, nextWeek, { youtubeUrl: "youtu.be/ep26" })).ok,
      true
    );
    assert.equal((await setStatus(26, "live")).ok, true);
    assert.equal((await episodeRow(26)).starts_ms, nextWeekMs);

    assert.equal((await setStatus(26, "planned")).ok, true);
    assert.equal((await episodeRow(26)).starts_ms, nextWeekMs);

    assert.equal((await setStatus(26, "live")).ok, true);
    assert.equal((await setStatus(26, "ended")).ok, true);
    assert.ok(nearNow((await episodeRow(26)).starts_ms));

    // Started late: real start replaces old planned time and is preserved across end + resume
    await saveEpisode(27, isoOffset(2 * DAY_MS));
    await app.pool.query(
      "UPDATE episodes SET starts_at = (now() AT TIME ZONE 'UTC') - interval '40 minutes' WHERE number = 27"
    );
    assert.equal((await setStatus(27, "live", true)).ok, true);
    const realStart = (await episodeRow(27)).starts_ms;
    assert.ok(nearNow(realStart));

    await setStatus(27, "live", true);
    await setStatus(27, "ended");
    assert.equal((await episodeRow(27)).starts_ms, realStart);

    // Resuming within 12 hours continues the same stream and keeps the real start
    await setStatus(27, "live", true);
    assert.equal((await episodeRow(27)).starts_ms, realStart);
    await setStatus(27, "ended");
    await setStatus(27, "ended");
    assert.equal((await episodeRow(27)).starts_ms, realStart);

    // Cancelled planned stream clears its date
    await saveEpisode(29, nextWeek);
    await setStatus(29, "ended");
    assert.equal((await episodeRow(29)).starts_ms, null);

    // Date removed while live still records a real start when ended
    await setStatus(30, "live", true);
    await saveEpisode(30, null);
    await setStatus(30, "ended");
    assert.ok(nearNow((await episodeRow(30)).starts_ms));

    // Past episode number saved via saveEpisode is stored as ended
    await saveEpisode(5, null, { youtubeUrl: "youtu.be/old5" });
    assert.equal((await episodeRow(5)).status, "ended");
  });

  it("preserves the real start when a stale admin form saves after Go live, and handles concurrent presses", async () => {
    await seedQueue(app.pool, 6, { episodes: 25 });

    // Stale form opened while planned saves its link after Go live without clobbering starts_at
    await app.pool.query("DELETE FROM episodes");
    await app.pool.query(
      "INSERT INTO episodes (number, status, starts_at) VALUES (26, 'planned', date_trunc('minute', now() AT TIME ZONE 'UTC') - interval '20 minutes')"
    );
    assert.equal((await setStatus(26, "live")).ok, true);
    const realStart = (await episodeRow(26)).starts_ms;

    const saveStalePlanned = (startsAt, youtubeUrl) =>
      app.callAction(
        "saveEpisode",
        [
          {
            number: 26,
            shownStatus: "planned",
            startsAt,
            twitchUrl: "",
            xUrl: "",
            youtubeUrl,
          },
        ],
        { path: "/admin" }
      );

    const staleSave = await saveStalePlanned(
      isoOffset(30 * MIN_MS),
      "https://youtube.com/live/stale-link"
    );
    assert.equal(staleSave.ok, true);
    assert.equal(staleSave.keptStart, true);
    const afterStale = await episodeRow(26);
    assert.equal(afterStale.status, "live");
    assert.equal(afterStale.starts_ms, realStart);
    assert.equal(afterStale.youtube_url, "https://youtube.com/live/stale-link");

    // 20 concurrent rounds of Go live racing against a stale planned Save
    const oldPlanned = new Date(
      Math.floor(Date.now() / MIN_MS) * MIN_MS - 40 * MIN_MS
    ).toISOString();
    const bumpedPlanned = new Date(
      Date.parse(oldPlanned) + MIN_MS
    ).toISOString();

    for (let round = 0; round < 20; round += 1) {
      await app.pool.query("DELETE FROM episodes");
      await app.pool.query(
        "INSERT INTO episodes (number, status, starts_at) VALUES (26, 'planned', $1::timestamp)",
        [oldPlanned]
      );
      const startedAt = Date.now();
      const [liveRes, saveRes] = await Promise.all([
        wait(round % 5).then(() => setStatus(26, "live")),
        wait((round + 2) % 5).then(() =>
          saveStalePlanned(bumpedPlanned, "https://youtube.com/live/race")
        ),
      ]);
      assert.equal(liveRes.ok, true);
      assert.equal(saveRes.ok, true);
      const row = await episodeRow(26);
      assert.equal(row.status, "live");
      assert.ok(Math.abs(row.starts_ms - startedAt) < 60_000);
      assert.equal(row.youtube_url, "https://youtube.com/live/race");
    }

    // 15 rounds of 4 concurrent Go live presses on the same new episode: never an error
    for (let round = 0; round < 15; round += 1) {
      await app.pool.query("DELETE FROM episodes");
      const results = await Promise.all(
        [26, 26, 26, 26].map((n) => setStatus(n, "live"))
      );
      assert.equal(
        results.every((r) => r.ok),
        true
      );
      const [{ count }] = await app.query(
        "SELECT count(*)::int AS count FROM episodes WHERE status = 'live'"
      );
      assert.equal(count, 1);
    }

    // 10 rounds of 4 different episodes going live at once: exactly one wins
    for (let round = 0; round < 10; round += 1) {
      await app.pool.query("DELETE FROM episodes");
      const results = await Promise.all(
        [30, 31, 32, 33].map((n) => setStatus(n, "live", true))
      );
      assert.equal(results.filter((r) => r.ok).length, 1);
      const [{ count }] = await app.query(
        "SELECT count(*)::int AS count FROM episodes WHERE status = 'live'"
      );
      assert.equal(count, 1);
    }
  });

  it("rejects malformed inputs and handles a missing episodes table cleanly", async () => {
    const badFields = await app.callAction(
      "saveEpisode",
      [
        {
          number: 0,
          shownStatus: "planned",
          startsAt: "not-a-date",
          twitchUrl: "bad",
          xUrl: "bad",
          youtubeUrl: "bad",
        },
      ],
      { path: "/admin" }
    );
    assert.equal(badFields.ok, false);
    assert.deepEqual(Object.keys(badFields.fields).sort(), [
      "number",
      "startsAt",
      "twitchUrl",
      "xUrl",
      "youtubeUrl",
    ]);

    for (const odd of [[], [null], ["x"], [{}]]) {
      assert.equal(
        (await app.callAction("saveEpisode", odd, { path: "/admin" })).ok,
        false
      );
    }
    assert.equal((await setStatus(26, "unknown")).ok, false);
    assert.equal((await setStatus("26", "live")).ok, false);

    await app.pool.query(
      "ALTER TABLE episodes RENAME TO episodes_temp_missing"
    );
    try {
      const saveRes = await app.callAction(
        "saveEpisode",
        [
          {
            number: 26,
            shownStatus: "planned",
            startsAt: null,
            twitchUrl: "",
            xUrl: "",
            youtubeUrl: "",
          },
        ],
        { path: "/admin" }
      );
      assert.equal(saveRes.ok, false);
      assert.match(saveRes.message, MISSING_TABLE_RE);

      const liveRes = await setStatus(26, "live", true);
      assert.equal(liveRes.ok, false);
      assert.match(liveRes.message, MISSING_TABLE_RE);
    } finally {
      await app.pool.query(
        "ALTER TABLE episodes_temp_missing RENAME TO episodes"
      );
    }
  });
});
