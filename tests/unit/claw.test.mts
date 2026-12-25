import assert from "node:assert/strict";
import { describe, it } from "node:test";
import scene from "@/components/claw/pit/files/scene.json" with {
  type: "json",
};

describe("claw toys", () => {
  it("names toys that lie in each other's way on both sides", () => {
    for (const [index, { clash }] of scene.picks.entries()) {
      for (const other of clash) {
        assert.ok(
          scene.picks[other].clash.includes(index),
          `toy ${index} names ${other}, but not the other way round`
        );
      }
    }
  });
});
