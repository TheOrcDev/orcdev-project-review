import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { createSuiteApp } from "../harness/app.mjs";
import { readQueueState, seedQueue } from "../harness/db.mjs";

const ADMIN_ONLY_RE = /Only the admin/;
const GITHUB_AUTH_URL_RE = /^https:\/\/github\.com\/login\/oauth\/authorize/;
const VOTE_LINK_RE = /href="\/vote\b/;

// Every exported Server Action in the app must be listed here so a newly added
// action fails CI until its access control is reviewed and tested.
const EXPECTED_SERVER_ACTIONS = [
  "archiveStreamProjects",
  "createProject",
  "createVotingRound",
  "getLiveEpisode",
  "getOpenPick",
  "getPool",
  "getRecord",
  "markRevealed",
  "saveEpisode",
  "setEpisodeStatus",
  "startPick",
  "voidPick",
];

function assertRedirectOrStreamRedirect(res, html, targetPath, label) {
  const headerLoc = res.headers.get("location");
  if (res.status >= 300 && res.status < 400 && headerLoc === targetPath) {
    return;
  }
  assert.equal(res.status, 200, label);
  assert.ok(
    html.includes(`NEXT_REDIRECT;replace;${targetPath};`),
    `${label}: expected redirect to ${targetPath}`
  );
}

function assertNotFoundOrStreamNotFound(res, html, label) {
  if (res.status === 404) {
    return;
  }
  assert.equal(res.status, 200, label);
  assert.ok(
    html.includes("NEXT_HTTP_ERROR_FALLBACK;404"),
    `${label}: expected 404 fallback`
  );
}

describe("admin access control, security headers, and hidden voting", () => {
  let app;

  before(async () => {
    app = await createSuiteApp("access");
    await seedQueue(app.pool, 5, { episodes: 25 });
    await app.pool.query(
      `INSERT INTO voting_rounds (batch, title, livestream_url, opens_at, closes_at)
       VALUES (25, 'Episode 25', 'https://example.test/stream-25', now() - interval '1 day', now() + interval '30 days')`
    );
  });

  after(async () => {
    await app?.close();
  });

  it("closes admin pages to signed-out visitors and normal users, and opens them to admins", async () => {
    // /admin: signed-out redirects to login; normal user gets 404; admin gets stream controls data
    const adminVisitor = await app.fetchPath("/admin", { role: null });
    const adminVisitorHtml = await adminVisitor.text();
    assertRedirectOrStreamRedirect(
      adminVisitor,
      adminVisitorHtml,
      "/login?callbackURL=/admin",
      "/admin signed out"
    );
    assert.equal(adminVisitorHtml.includes("nextNumber"), false);

    const adminUser = await app.fetchPath("/admin", { role: "user" });
    const adminUserHtml = await adminUser.text();
    assertNotFoundOrStreamNotFound(adminUser, adminUserHtml, "/admin user");
    assert.equal(adminUserHtml.includes("nextNumber"), false);

    const adminOk = await app.fetchPath("/admin", { role: "admin" });
    assert.equal(adminOk.status, 200);
    const adminHtml = await adminOk.text();
    assert.equal(adminHtml.includes("NEXT_REDIRECT;"), false);
    assert.equal(adminHtml.includes("NEXT_HTTP_ERROR_FALLBACK;404"), false);
    assert.ok(adminHtml.includes("nextNumber"));
    assert.equal(adminHtml.includes('id="batch"'), false);

    // /orc-machine: visitor and normal user see sleeping page; admin sees the machine
    for (const role of [null, "user"]) {
      const res = await app.fetchPath("/orc-machine", { role });
      assert.equal(res.status, 200, String(role));
      const html = await res.text();
      assert.ok(html.includes("only wakes up on stream"), String(role));
    }
    const machineAdmin = await app.fetchPath("/orc-machine", { role: "admin" });
    assert.equal(machineAdmin.status, 200);
    assert.equal(
      (await machineAdmin.text()).includes("only wakes up on stream"),
      false
    );

    // /orc-machine/old: visitor and normal user redirect to /orc-machine; admin gets picker tools
    for (const role of [null, "user"]) {
      const res = await app.fetchPath("/orc-machine/old", { role });
      const html = await res.text();
      assertRedirectOrStreamRedirect(
        res,
        html,
        "/orc-machine",
        `/orc-machine/old (${role ?? "signed out"})`
      );
      assert.equal(html.includes("Admin Tools"), false);
    }
    const oldAdmin = await app.fetchPath("/orc-machine/old", { role: "admin" });
    assert.equal(oldAdmin.status, 200);
    const oldAdminHtml = await oldAdmin.text();
    assert.equal(oldAdminHtml.includes("NEXT_REDIRECT;"), false);
    assert.ok(
      oldAdminHtml.includes("Pick a Project") ||
        oldAdminHtml.includes("Admin Tools")
    );

    // /orc-machine/practice: visitor and normal user gated; admin gets practice machine
    for (const role of [null, "user"]) {
      const res = await app.fetchPath("/orc-machine/practice", { role });
      assert.equal(res.status, 200, String(role));
      assert.ok((await res.text()).includes("Practice is only for OrcDev"));
    }
    const practiceAdmin = await app.fetchPath("/orc-machine/practice", {
      role: "admin",
    });
    assert.equal(practiceAdmin.status, 200);
    assert.equal(
      (await practiceAdmin.text()).includes("Practice is only for OrcDev"),
      false
    );
  });

  it("refuses every admin server action for non-admins and allows only reviewed actions in the build", async () => {
    const exportedActions = app.actionNames
      .filter((name) => !name.startsWith("$$RSC"))
      .sort();
    assert.deepEqual(exportedActions, EXPECTED_SERVER_ACTIONS);

    const beforeState = await readQueueState(app.pool);

    for (const role of [null, "user"]) {
      const label = role ?? "signed out";
      assert.equal(
        (await app.callAction("startPick", [randomUUID(), null], { role }))
          .status,
        "unauthorized",
        `startPick (${label})`
      );
      assert.equal(
        (await app.callAction("markRevealed", [randomUUID()], { role })).status,
        "unauthorized",
        `markRevealed (${label})`
      );
      assert.equal(
        (await app.callAction("voidPick", [randomUUID(), "discard"], { role }))
          .status,
        "unauthorized",
        `voidPick (${label})`
      );
      assert.equal(
        (await app.callAction("archiveStreamProjects", [true], { role }))
          .status,
        "unauthorized",
        `archiveStreamProjects (${label})`
      );
      assert.equal(await app.callAction("getOpenPick", [], { role }), null);
      assert.deepEqual(await app.callAction("getPool", [], { role }), []);
      assert.equal(await app.callAction("getLiveEpisode", [], { role }), null);

      assert.equal(
        (
          await app.callAction(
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
            { path: "/admin", role }
          )
        ).ok,
        false,
        `saveEpisode (${label})`
      );
      assert.equal(
        (
          await app.callAction("setEpisodeStatus", [26, "live", true], {
            path: "/admin",
            role,
          })
        ).ok,
        false,
        `setEpisodeStatus (${label})`
      );
      const roundRes = await app.callFormAction(
        "createVotingRound",
        { batch: "26", durationDays: "7", livestreamUrl: "", title: "Ep 26" },
        { role }
      );
      assert.match(
        roundRes.error ?? "",
        ADMIN_ONLY_RE,
        `createVotingRound (${label})`
      );
    }

    assert.deepEqual(await readQueueState(app.pool), beforeState);
    assert.equal(
      (await app.query("SELECT count(*)::int AS count FROM episodes"))[0].count,
      0
    );
  });

  it("sends security headers on responses and rejects cross-site sign-in requests", async () => {
    for (const route of [
      "/",
      "/login",
      "/orc-machine",
      "/api/vote",
      "/orcdev.png",
      "/no-such-page",
    ]) {
      const res = await app.fetchPath(route);
      assert.equal(res.headers.get("x-frame-options"), "DENY", route);
      assert.equal(
        res.headers.get("content-security-policy"),
        "frame-ancestors 'none'",
        route
      );
      assert.equal(res.headers.get("x-content-type-options"), "nosniff", route);
      assert.equal(
        res.headers.get("referrer-policy"),
        "strict-origin-when-cross-origin",
        route
      );
      assert.ok(res.headers.get("permissions-policy"), route);
      assert.equal(res.headers.get("x-powered-by"), null, route);
    }

    let ip = 10;
    const signIn = (callbackURL, origin = app.baseUrl, role = null) => {
      ip += 1;
      return app.fetchPath("/api/auth/sign-in/social", {
        body: JSON.stringify({ callbackURL, provider: "github" }),
        headers: {
          "content-type": "application/json",
          origin,
          "x-forwarded-for": `203.0.113.${ip}`,
        },
        method: "POST",
        role,
      });
    };

    const valid = await signIn("/admin");
    assert.equal(valid.status, 200);
    const validBody = await valid.json();
    assert.match(validBody.url, GITHUB_AUTH_URL_RE);
    assert.ok(
      validBody.url.includes(
        encodeURIComponent(`${app.baseUrl}/api/auth/callback/github`)
      )
    );

    for (const badCallback of [
      "https://evil.example/x",
      "//evil.example/x",
      "http://localhost:3000/x",
    ]) {
      assert.equal((await signIn(badCallback)).status, 403, badCallback);
    }

    for (const badOrigin of ["http://localhost:3000", "https://evil.example"]) {
      assert.equal(
        (await signIn("/admin", badOrigin, "user")).status,
        403,
        badOrigin
      );
    }
    assert.equal((await signIn("/admin", app.baseUrl, "user")).status, 200);
  });

  it("keeps hidden voting routes, APIs, and admin actions closed while voting is disabled", async () => {
    const [{ id: roundId }] = await app.query(
      "SELECT id FROM voting_rounds WHERE batch = 25"
    );
    const [{ id: projectId }] = await app.query(
      "SELECT id FROM reviewed_projects WHERE batch = 25 LIMIT 1"
    );

    // /vote and /vote/25 redirect to / for every role
    for (const role of [null, "user", "admin"]) {
      for (const route of ["/vote", "/vote/25"]) {
        const res = await app.fetchPath(route, { role });
        assert.ok(res.status >= 300 && res.status < 400, `${route} (${role})`);
        assert.equal(res.headers.get("location"), "/", `${route} (${role})`);
      }
    }

    // /api/vote refuses even concurrent attempts and stores zero votes
    const concurrentVotes = await Promise.all(
      [null, "user", "user", "admin"].map((role) =>
        app.fetchPath("/api/vote", {
          body: JSON.stringify({ projectId, roundId }),
          headers: { "content-type": "application/json" },
          method: "POST",
          role,
        })
      )
    );
    for (const res of concurrentVotes) {
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.error, "Voting is switched off.");
    }
    assert.equal(
      (await app.query("SELECT count(*)::int AS count FROM votes"))[0].count,
      0
    );

    // /api/vote/announce refuses for admin and non-admin and sets no winner
    for (const role of [null, "user", "admin"]) {
      const res = await app.fetchPath("/api/vote/announce", {
        body: JSON.stringify({ roundId }),
        headers: { "content-type": "application/json" },
        method: "POST",
        role,
      });
      assert.equal(res.status, 403, String(role));
    }
    assert.equal(
      (
        await app.query("SELECT winner_id FROM voting_rounds WHERE id = $1", [
          roundId,
        ])
      )[0].winner_id,
      null
    );

    // createVotingRound refuses for admin too while voting is off
    const roundRes = await app.callFormAction(
      "createVotingRound",
      { batch: "26", durationDays: "7", livestreamUrl: "", title: "Ep 26" },
      { role: "admin" }
    );
    assert.equal(roundRes.error, "Voting is switched off.");
    assert.equal(
      (await app.query("SELECT count(*)::int AS count FROM voting_rounds"))[0]
        .count,
      1
    );

    // Public pages do not link to /vote
    for (const route of ["/", "/episodes"]) {
      const res = await app.fetchPath(route);
      assert.equal(res.status, 200, route);
      const html = await res.text();
      assert.equal(VOTE_LINK_RE.test(html), false, route);
    }
  });
});
