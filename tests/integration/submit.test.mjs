import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createSuiteApp } from "../harness/app.mjs";

describe("project submissions, duplicates, rate limits, and records", () => {
  let app;
  let ipCounter = 1;

  const nextIp = () => {
    const id = ipCounter;
    ipCounter += 1;
    return `203.0.${113 + Math.floor(id / 256)}.${id % 256}`;
  };

  const makeProject = (index, overrides = {}) => ({
    description: "Made-up project for automated test suite.",
    githubRepoUrl: `github.com/toy-drop-sample/s-${index}`,
    name: `Project ${index}`,
    xHandle: "",
    ...overrides,
  });

  const submit = (args, ip = nextIp()) =>
    app.callAction("createProject", args, {
      headers: {
        "x-forwarded-for": ip,
        "x-real-ip": ip,
      },
      path: "/submit-project",
      role: null,
    });

  const projectCount = async () =>
    (await app.query("SELECT count(*)::int AS count FROM projects"))[0].count;

  const clearQueue = () => app.pool.query("TRUNCATE projects, records");

  const isDuplicate = (res) =>
    res.ok === false && res.message.startsWith("This project is already");

  before(async () => {
    app = await createSuiteApp("submit");
  });

  after(async () => {
    await app?.close();
  });

  it("cleans input, ignores extra columns, validates fields, and rejects malformed payloads", async () => {
    await clearQueue();

    const saved = await submit([
      makeProject(1, {
        githubRepoUrl: "https://www.github.com/Toy-Drop-Sample/Neat.git",
        name: "  Neat Tool ",
        xHandle: "https://x.com/@Some_1?s=20",
      }),
    ]);
    assert.deepEqual(saved, { ok: true });

    const [row] = await app.query("SELECT * FROM projects");
    assert.equal(row.name, "Neat Tool");
    assert.equal(
      row.github_repo_url,
      "https://github.com/toy-drop-sample/neat"
    );
    assert.equal(row.x_handle, "Some_1");

    // Injected system columns are ignored
    const injectedId = "11111111-1111-4111-8111-111111111111";
    const injected = await submit([
      makeProject(2, {
        createdAt: "2020-01-01",
        deletedAt: "2020-01-01",
        id: injectedId,
        resetDate: "2020-01-01",
        updatedAt: "2020-01-01",
      }),
    ]);
    assert.equal(injected.ok, true);
    const [row2] = await app.query(
      "SELECT * FROM projects WHERE name = 'Project 2'"
    );
    assert.notEqual(row2.id, injectedId);
    assert.equal(row2.deleted_at, null);
    assert.equal(row2.reset_date, null);
    assert.ok(row2.created_at.getFullYear() > 2020);

    // Every invalid field reports a field error
    const countBefore = await projectCount();
    const invalid = await submit([
      makeProject(3, {
        description: "d".repeat(1001),
        githubRepoUrl: "https://gitlab.com/a/b",
        name: "ab",
        xHandle: "two words",
      }),
    ]);
    assert.equal(invalid.ok, false);
    assert.deepEqual(Object.keys(invalid.fields).sort(), [
      "description",
      "githubRepoUrl",
      "name",
      "xHandle",
    ]);

    // Malformed argument shapes return polite errors without throwing
    for (const badArgs of [
      [],
      [null],
      ["text"],
      [[]],
      [{ description: 1, githubRepoUrl: [], name: {}, xHandle: null }],
      [{ name: "Only a name" }],
    ]) {
      const res = await submit(badArgs);
      assert.equal(res.ok, false);
      assert.equal(typeof res.message, "string");
    }
    assert.equal(await projectCount(), countBefore);
  });

  it("blocks duplicate repos and names across spellings, legacy rows, resets, and concurrent bursts", async () => {
    await clearQueue();
    assert.equal(
      (
        await submit([
          makeProject(1, {
            githubRepoUrl: "https://github.com/toy-drop-sample/neat",
            name: "Neat   Tool\u200B",
          }),
        ])
      ).ok,
      true
    );

    // Same repo under different URL spellings (including repeated .git suffixes)
    for (const url of [
      "https://github.com/toy-drop-sample/neat",
      "GITHUB.com/Toy-Drop-Sample/NEAT/",
      "http://github.com/toy-drop-sample/neat.git",
      "https://github.com/toy-drop-sample/neat.git.git",
      "https://github.com/toy-drop-sample/NEAT.GIT.git.git/",
      "https://github.com/toy-drop-sample/neat.git.git/tree/main",
      "https://github.com/toy-drop-sample/neat/tree/main",
      "https://www.github.com/toy-drop-sample/neat?tab=readme",
      "https://github.com/toy-drop-sample/neat#top",
    ]) {
      assert.equal(
        isDuplicate(await submit([makeProject(9, { githubRepoUrl: url })])),
        true,
        url
      );
    }

    // Repo consisting only of .git suffixes is rejected
    assert.equal(
      (
        await submit([
          makeProject(91, {
            githubRepoUrl: "https://github.com/toy-drop-sample/.git.git",
          }),
        ])
      ).ok,
      false
    );

    // Same name differing only in case, spacing, joiners, or emoji variation selectors
    for (const variant of [
      "NEAT tool",
      "Neat\u200D Tool",
      "Neat \u200D Tool",
      "\u200CNeat Tool \u200D",
    ]) {
      assert.equal(
        isDuplicate(await submit([makeProject(10, { name: variant })])),
        true,
        JSON.stringify(variant)
      );
    }

    assert.equal(
      (
        await submit([
          makeProject(92, {
            githubRepoUrl: "https://github.com/toy-drop-sample/heart-a",
            name: "❤️ tools",
          }),
        ])
      ).ok,
      true
    );
    assert.equal(
      isDuplicate(
        await submit([
          makeProject(93, {
            githubRepoUrl: "https://github.com/toy-drop-sample/heart-b",
            name: "❤ tools",
          }),
        ])
      ),
      true
    );

    // Matches older rows stored with unnormalized URLs, while similar repo names still pass
    for (const legacyUrl of [
      "github.com/toy-drop-sample/legacy-app",
      "https://www.github.com/toy-drop-sample/legacy-app/",
      "https://github.com/toy-drop-sample/legacy-app.git",
      "https://github.com/toy-drop-sample/legacy-app.git.git",
      "https://github.com/toy-drop-sample/legacy-app/tree/main",
      "https://www.github.com/toy-drop-sample/legacy-app?tab=readme",
      "https://github.com/toy-drop-sample/legacy-app#top",
    ]) {
      await clearQueue();
      await app.pool.query(
        "INSERT INTO projects (name, description, github_repo_url) VALUES ('Old', 'd', $1)",
        [legacyUrl]
      );
      assert.equal(
        isDuplicate(
          await submit([
            makeProject(20, {
              githubRepoUrl: "https://github.com/toy-drop-sample/legacy-app",
            }),
          ])
        ),
        true,
        legacyUrl
      );
      assert.equal(
        (
          await submit([
            makeProject(21, {
              githubRepoUrl: "https://github.com/toy-drop-sample/legacy-app-2",
            }),
          ])
        ).ok,
        true
      );
    }

    // Reset queue repo still returns polite duplicate error
    await app.pool.query("UPDATE projects SET reset_date = now()");
    assert.equal(
      isDuplicate(
        await submit([
          makeProject(22, {
            githubRepoUrl: "https://github.com/toy-drop-sample/legacy-app",
          }),
        ])
      ),
      true
    );

    // 5 rounds of 8 identical concurrent submissions: 1 saved, 7 polite duplicates
    for (let round = 0; round < 5; round += 1) {
      await clearQueue();
      const burst = await Promise.all(
        Array.from({ length: 8 }, () => submit([makeProject(30)]))
      );
      assert.equal(burst.filter((r) => r.ok).length, 1);
      assert.equal(burst.filter(isDuplicate).length, 7);
      assert.equal(await projectCount(), 1);
    }
  });

  it("enforces per-IP and flood limits without charging rejected tries, and rolls back on DB failure", async () => {
    const isRateLimited = (res) =>
      res.ok === false &&
      res.message.startsWith("Many projects came from your connection");

    // Duplicates and invalid forms release their slot and do not consume per-IP quota
    await clearQueue();
    assert.equal((await submit([makeProject(400)], "198.51.100.50")).ok, true);
    const dupBurst = await Promise.all(
      Array.from({ length: 40 }, () =>
        submit([makeProject(400)], "198.51.100.50")
      )
    );
    assert.ok(dupBurst.filter(isDuplicate).length >= 29);
    assert.equal((await submit([makeProject(401)], "198.51.100.50")).ok, true);

    for (let i = 0; i < 35; i += 1) {
      await submit([{ name: "x" }], "198.51.100.51");
    }
    assert.equal((await submit([makeProject(402)], "198.51.100.51")).ok, true);

    // 45 concurrent submissions from one IPv4 address: exactly 30 saved, 15 limited
    await clearQueue();
    const sameIpBurst = await Promise.all(
      Array.from({ length: 45 }, (_, i) =>
        submit([makeProject(500 + i)], "198.51.100.7")
      )
    );
    assert.equal(sameIpBurst.filter((r) => r.ok).length, 30);
    assert.equal(sameIpBurst.filter(isRateLimited).length, 15);
    assert.equal(await projectCount(), 30);
    assert.equal((await submit([makeProject(560)], "198.51.100.8")).ok, true);

    // IPv6 /64 grouping and IPv4-mapped IPv6 separation
    const v6Batch = async (addresses, offset) => {
      const results = await Promise.all(
        addresses.map((addr, idx) => submit([makeProject(offset + idx)], addr))
      );
      return results.filter((r) => r.ok).length;
    };
    assert.equal(
      await v6Batch(
        Array.from(
          { length: 35 },
          (_, i) => `2001:db8::${(i + 1).toString(16)}`
        ),
        600
      ),
      30
    );
    assert.equal(
      await v6Batch(["2001:0DB8:0:0:ffff::1", "2001:db8:0:0:1:2:3:4"], 650),
      0
    );
    assert.equal(await v6Batch(["2001:db8:0:1::1", "2001:db8:1::1"], 660), 2);
    assert.equal(
      await v6Batch(
        Array.from({ length: 35 }, (_, i) => `::ffff:192.0.2.${i + 1}`),
        700
      ),
      35
    );

    // Flood limit stops at exactly 500 in 10 minutes and releases per-IP reservations
    await clearQueue();
    await app.pool.query(
      "INSERT INTO projects (name, description, github_repo_url) SELECT 'Flood ' || i, 'd', 'https://github.com/toy-drop-sample/f-' || i FROM generate_series(1, 495) AS i"
    );
    const floodBurst = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        submit([makeProject(1300 + i)], "198.51.100.90")
      )
    );
    assert.equal(floodBurst.filter((r) => r.ok).length, 5);
    assert.equal(await projectCount(), 500);
    assert.ok(
      floodBurst
        .filter((r) => !r.ok)
        .every((r) => r.message.startsWith("Many projects are"))
    );

    await app.pool.query(
      "UPDATE projects SET created_at = now() - interval '11 minutes'"
    );
    // The 5 saved above count against 198.51.100.90, leaving 25 slots — the 7 flooded tries cost 0
    assert.equal(
      await v6Batch(
        Array.from({ length: 30 }, () => "198.51.100.90"),
        1400
      ),
      25
    );

    // Forced DB trigger error on records rolls back the project insert without leaking details
    await clearQueue();
    await app.pool.query(
      "CREATE OR REPLACE FUNCTION test_submit_boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'secret-trigger-text'; END $$; CREATE TRIGGER test_submit_boom BEFORE INSERT OR UPDATE ON records FOR EACH ROW EXECUTE FUNCTION test_submit_boom()"
    );
    try {
      const failed = await submit([makeProject(1500)]);
      assert.equal(failed.ok, false);
      assert.ok(failed.message.startsWith("The project could not"));
      assert.equal(
        JSON.stringify(failed).includes("secret-trigger-text"),
        false
      );
      assert.equal(await projectCount(), 0);
    } finally {
      await app.pool.query(
        "DROP TRIGGER IF EXISTS test_submit_boom ON records"
      );
    }
  });

  it("maintains the queue record accurately without writing on page loads", async () => {
    const readRecords = () =>
      app.query(
        "SELECT highest_project_count AS highest, updated_at FROM records ORDER BY 1"
      );

    const setQueue = async (count, record) => {
      await clearQueue();
      if (count > 0) {
        await app.pool.query(
          "INSERT INTO projects (name, description, github_repo_url) SELECT 'Q' || i, 'd', 'https://github.com/toy-drop-sample/q-' || i FROM generate_series(1, $1::int) AS i",
          [count]
        );
      }
      if (record !== null) {
        await app.pool.query(
          "INSERT INTO records (highest_project_count) VALUES ($1)",
          [record]
        );
      }
    };

    // Page loads must never write to records or projects
    await app.pool.query(
      "CREATE OR REPLACE FUNCTION test_no_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'write on page load'; END $$"
    );
    await app.pool.query(
      "CREATE TRIGGER test_no_write BEFORE INSERT OR UPDATE OR DELETE ON records FOR EACH STATEMENT EXECUTE FUNCTION test_no_write()"
    );
    try {
      await app.pool.query("ALTER TABLE records DISABLE TRIGGER test_no_write");
      await setQueue(5, 40);
      await app.pool.query("ALTER TABLE records ENABLE TRIGGER test_no_write");
      const pageRes = await app.fetchPath("/orc-machine");
      assert.equal(pageRes.status, 200);
      const shows = async (res, text) =>
        (await res.text()).replaceAll("<!-- -->", "").includes(text);
      assert.ok(await shows(pageRes, "Record 40<"));
      const machine = await app.fetchPath("/orc-machine", { role: "admin" });
      assert.ok(await shows(machine, "Record <b>40</b>"));
      await app.pool.query("ALTER TABLE records DISABLE TRIGGER test_no_write");
      assert.equal((await readRecords())[0].highest, 40);
    } finally {
      await app.pool.query("DROP TRIGGER IF EXISTS test_no_write ON records");
    }

    // No record yet starts at 123, not 6
    await setQueue(5, null);
    assert.equal((await submit([makeProject(2001)])).ok, true);
    assert.deepEqual(
      (await readRecords()).map((r) => r.highest),
      [123]
    );

    // Below existing record: untouched
    await setQueue(5, 40);
    const [beforeRec] = await readRecords();
    assert.equal((await submit([makeProject(2002)])).ok, true);
    const [afterRec] = await readRecords();
    assert.equal(afterRec.highest, 40);
    assert.equal(afterRec.updated_at.getTime(), beforeRec.updated_at.getTime());

    // Raises when exceeded and never lowers after queue is emptied
    await setQueue(40, 40);
    assert.equal((await submit([makeProject(2003)])).ok, true);
    assert.equal((await readRecords())[0].highest, 41);

    await app.pool.query("DELETE FROM projects");
    assert.equal((await submit([makeProject(2004)])).ok, true);
    assert.equal((await readRecords())[0].highest, 41);

    // Concurrent submissions raise record to the exact total
    for (let round = 0; round < 6; round += 1) {
      await setQueue(10, 10);
      await Promise.all(
        Array.from({ length: 8 }, (_, k) =>
          submit([makeProject(2100 + round * 10 + k)])
        )
      );
      assert.equal((await readRecords())[0].highest, 18);
    }
  });
});
