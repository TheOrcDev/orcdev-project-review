import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  episodeRules,
  parseEpisodeNumber,
  streamLink,
} from "@/lib/episode-rules";
import { parseRepoUrl, projectRules } from "@/lib/project-rules";
import { randomIndex } from "@/lib/random-index";
import { toReturnPath } from "@/lib/return-path";
import { addressKey } from "@/lib/submission-limit";
import { type Episode, toStreamState } from "@/server/episode-queries";

describe("project submission rules", () => {
  it("normalizes GitHub repository URLs and rejects invalid ones", () => {
    const expected = "https://github.com/toy-drop-sample/neat";
    const equivalent = [
      "github.com/toy-drop-sample/neat",
      "https://www.github.com/Toy-Drop-Sample/Neat.git",
      "http://github.com/toy-drop-sample/neat/",
      "https://github.com/toy-drop-sample/neat/tree/main",
      "https://github.com/toy-drop-sample/neat?tab=readme",
      "https://github.com/toy-drop-sample/neat#top",
    ];

    for (const input of equivalent) {
      assert.equal(parseRepoUrl(input), expected, input);
    }

    const invalid = [
      "",
      "https://gitlab.com/a/b",
      "https://github.com/owner",
      "https://github.com/owner/.",
      "https://github.com/owner/..",
      "https://github.com.evil.test/a/b",
    ];
    for (const input of invalid) {
      assert.equal(parseRepoUrl(input), null, input);
    }
  });

  it("rejects invisible-only names and preserves valid scripts and emoji", () => {
    const base = {
      description: "A test project",
      githubRepoUrl: "github.com/toy-drop-sample/app",
      xHandle: "",
    };

    const badNames = [
      "\u200B\u200B\u200B",
      "\u200D\u200D\u200D\u200D",
      "\u3164\u3164\u3164",
      "\u2800\u2800\u2800",
      "\u00AD\u00AD\u00AD",
      "\u3000\u3000\u3000",
      "\u200E\u200F\uFEFF",
      "a\u200Bb\u200B",
    ];
    for (const name of badNames) {
      const parsed = projectRules.safeParse({ ...base, name });
      assert.equal(parsed.success, false, JSON.stringify(name));
    }

    for (const name of ["Family 👨‍👩‍👧 app", "می‌خواهم", "हिन्दी", "❤️ tools"]) {
      const parsed = projectRules.safeParse({ ...base, name });
      assert.equal(parsed.success, true, name);
      if (parsed.success) {
        assert.equal(parsed.data.name, name);
      }
    }

    const cleaned = projectRules.safeParse({
      ...base,
      name: "  Neat   Tool\u200B ",
      xHandle: "https://x.com/@Some_1?s=20",
    });
    assert.equal(cleaned.success, true);
    if (cleaned.success) {
      assert.equal(cleaned.data.name, "Neat Tool");
      assert.equal(cleaned.data.xHandle, "Some_1");
    }
  });

  it("rejects non-X links and malformed X handles", () => {
    const base = {
      description: "About",
      githubRepoUrl: "github.com/toy-drop-sample/x-check",
      name: "Valid Name",
    };
    const badHandles = [
      "two words",
      "https://evil/orcdev",
      "https://evil.test/orcdev",
      "evil.test/orcdev",
      "orcdev/status",
      "https://x.com/",
      "https://notx.com/a",
      "https://x.com.evil.test/a",
      "https://orcdev",
    ];
    for (const xHandle of badHandles) {
      const parsed = projectRules.safeParse({ ...base, xHandle });
      assert.equal(parsed.success, false, xHandle);
    }
  });
});

describe("episode and stream link rules", () => {
  const parseField = (key: string, value: unknown) => {
    const result = episodeRules.safeParse({
      number: 1,
      shownStatus: "planned",
      startsAt: null,
      twitchUrl: "",
      xUrl: "",
      youtubeUrl: "",
      [key]: value,
    });
    return result.success
      ? (result.data as Record<string, unknown>)[key]
      : false;
  };

  it("validates YouTube, Twitch, X links, numbers, and timestamps", () => {
    const cases: [string, unknown, unknown][] = [
      [
        "youtubeUrl",
        "https://www.youtube.com/watch?v=abc&t=1",
        "https://www.youtube.com/watch?v=abc&t=1",
      ],
      ["youtubeUrl", " youtu.be/abc ", "https://youtu.be/abc"],
      ["youtubeUrl", "", null],
      ["twitchUrl", "twitch.tv/orc", "https://twitch.tv/orc"],
      [
        "xUrl",
        "https://twitter.com/i/broadcasts/1",
        "https://twitter.com/i/broadcasts/1",
      ],
      [
        "youtubeUrl",
        "https://youtube.com:443/live/abc",
        "https://youtube.com/live/abc",
      ],
      ["youtubeUrl", "http://youtube.com/watch?v=a", false],
      ["youtubeUrl", "https://youtube.com", false],
      ["youtubeUrl", "https://youtube.com.evil.test/a", false],
      ["youtubeUrl", "javascript:alert(1)//youtube.com/a", false],
      ["youtubeUrl", "https://youtube.com@evil.test/a", false],
      ["youtubeUrl", "https://u:p@youtube.com/a", false],
      ["youtubeUrl", "https://:secret@youtube.com/live/abc", false],
      ["youtubeUrl", "https://youtube.com:8443/live/abc", false],
      ["youtubeUrl", "https://youtube.com//", false],
      ["xUrl", "https://youtube.com/a", false],
      ["twitchUrl", "not a link", false],
      ["twitchUrl", "https://twitch.tv///", false],
      ["xUrl", "https://x.com/?a=1", false],
      ["number", 0, false],
      ["number", 1.5, false],
      ["startsAt", "tomorrow", false],
      ["startsAt", "2026-12-30T18:00:00", false],
      ["startsAt", "2026-12-30T18:00:00+01:00", "2026-12-30T18:00:00+01:00"],
    ];

    for (const [key, input, expected] of cases) {
      assert.deepEqual(parseField(key, input), expected, `${key}: ${input}`);
    }

    assert.equal(parseEpisodeNumber("25"), 25);
    assert.equal(parseEpisodeNumber("25abc"), null);
    assert.equal(parseEpisodeNumber("0"), null);
    assert.equal(streamLink.safeParse("https://youtu.be/demo").success, true);
    assert.equal(
      streamLink.safeParse("https://example.com/demo").success,
      false
    );
  });
});

describe("address keys and return paths", () => {
  it("groups IPv6 addresses by /64 and keeps IPv4 addresses distinct", () => {
    assert.equal(addressKey("203.0.113.10"), "203.0.113.10");
    assert.equal(addressKey("::ffff:192.0.2.5"), "192.0.2.5");
    assert.equal(
      addressKey("2001:db8::1"),
      addressKey("2001:0DB8:0:0:ffff::1")
    );
    assert.equal(addressKey("2001:db8::1"), addressKey("2001:db8:0:0:1:2:3:4"));
    assert.notEqual(addressKey("2001:db8::1"), addressKey("2001:db8:0:1::1"));
    assert.notEqual(addressKey("2001:db8::1"), addressKey("2001:db8:1::1"));
  });

  it("keeps internal return paths and rejects external or protocol-relative URLs", () => {
    assert.equal(toReturnPath("/admin"), "/admin");
    assert.equal(
      toReturnPath("/episodes?search=toy#top"),
      "/episodes?search=toy#top"
    );

    const fallback = toReturnPath(null);
    assert.equal(fallback, "/");
    for (const bad of [
      "https://evil.example/x",
      "//evil.example/x",
      "/.//evil.example",
      "javascript:alert(1)",
    ]) {
      assert.equal(toReturnPath(bad), fallback, bad);
    }
  });
});

describe("stream state transitions", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const HOUR = 60 * 60 * 1000;
  const NOW = Date.parse("2026-12-25T12:00:00Z");

  const ep = (partial: Partial<Episode> & { number: number }): Episode => ({
    startsAt: null,
    status: "planned",
    twitchUrl: null,
    xUrl: null,
    youtubeUrl: null,
    ...partial,
  });

  it("derives before, live, and after phases from episode rows and time", () => {
    assert.deepEqual(toStreamState([], NOW, 26), {
      next: null,
      phase: "before",
    });

    const plannedLater = ep({
      number: 27,
      startsAt: new Date(NOW + 9 * DAY).toISOString(),
    });
    const plannedSoon = ep({
      number: 26,
      startsAt: new Date(NOW + 2 * DAY).toISOString(),
    });
    const before = toStreamState([plannedLater, plannedSoon], NOW, 26);
    assert.equal(before.phase, "before");
    if (before.phase === "before") {
      assert.equal(before.next?.number, 26);
    }

    const live = toStreamState(
      [
        ep({
          number: 26,
          startsAt: new Date(NOW).toISOString(),
          status: "live",
        }),
        plannedLater,
      ],
      NOW,
      26
    );
    assert.equal(live.phase, "live");
    if (live.phase === "live") {
      assert.equal(live.episode.number, 26);
    }

    const after = toStreamState(
      [
        ep({
          number: 26,
          startsAt: new Date(NOW - 2 * DAY).toISOString(),
          status: "ended",
        }),
        plannedLater,
      ],
      NOW,
      27
    );
    assert.equal(after.phase, "after");
    if (after.phase === "after") {
      assert.equal(after.episode.number, 26);
      assert.equal(after.next?.number, 27);
    }

    const expiredAfter = toStreamState(
      [
        ep({
          number: 26,
          startsAt: new Date(NOW - 4 * DAY).toISOString(),
          status: "ended",
        }),
        plannedLater,
      ],
      NOW,
      27
    );
    assert.equal(expiredAfter.phase, "before");

    const futureEnded = toStreamState(
      [
        ep({
          number: 26,
          startsAt: new Date(NOW + 2 * HOUR).toISOString(),
          status: "ended",
        }),
      ],
      NOW,
      27
    );
    assert.equal(futureEnded.phase, "before");
  });
});

describe("randomIndex helper", () => {
  it("draws uniformly, handles edge counts, rejects invalid inputs, and re-rolls uneven top values", () => {
    const measureUniformity = (m: number, draws: number) => {
      const counts = new Array<number>(m).fill(0);
      for (let i = 0; i < draws; i += 1) {
        counts[randomIndex(m)] += 1;
      }
      const expected = draws / m;
      const chiSquare = counts.reduce(
        (sum, c) => sum + (c - expected) ** 2 / expected,
        0
      );
      return { allSeen: counts.every((c) => c > 0), chiSquare, counts };
    };

    for (const [m, limit] of [
      [2, 15.1],
      [3, 18.4],
      [7, 27.9],
      [10, 33.7],
    ] as const) {
      const draws = 100_000;
      // Each threshold has p < 1e-4; repeating once on an over-limit roll drops
      // false positives to ~1e-8 per check while any real skew fails both runs.
      const first = measureUniformity(m, draws);
      assert.ok(first.allSeen, `m=${m} missed a bucket: ${first.counts}`);
      if (first.chiSquare >= limit) {
        const second = measureUniformity(m, draws);
        assert.ok(second.allSeen, `m=${m} missed a bucket: ${second.counts}`);
        assert.ok(
          second.chiSquare < limit,
          `m=${m} exceeded chi2 limit twice (${first.chiSquare.toFixed(1)}, ${second.chiSquare.toFixed(1)}, limit ${limit})`
        );
      }
    }

    assert.equal(randomIndex(1), 0);
    const maxRoll = randomIndex(2 ** 32);
    assert.ok(Number.isInteger(maxRoll) && maxRoll >= 0);

    for (const bad of [
      0,
      -1,
      -5,
      2.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      2 ** 32 + 1,
    ]) {
      assert.throws(() => randomIndex(bad), RangeError, String(bad));
    }

    const originalGetRandomValues = crypto.getRandomValues.bind(crypto);
    try {
      const mockRolls = (rolls: number[]) => {
        let used = 0;
        crypto.getRandomValues = ((array: Uint32Array) => {
          array[0] = rolls[used];
          used += 1;
          return array;
        }) as typeof crypto.getRandomValues;
        return () => used;
      };

      const top = 2 ** 32 - 1;
      let countUsed = mockRolls([top, 5]);
      assert.equal(randomIndex(3), 2);
      assert.equal(countUsed(), 2);

      countUsed = mockRolls([top]);
      assert.equal(randomIndex(2), 1);
      assert.equal(countUsed(), 1);

      countUsed = mockRolls([2 ** 32 - 2, 0]);
      assert.equal(randomIndex(3), 2);
      assert.equal(countUsed(), 1);
    } finally {
      crypto.getRandomValues = originalGetRandomValues;
    }
  });
});
