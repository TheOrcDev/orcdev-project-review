import "server-only";
import { createHash } from "node:crypto";
import type { getStream } from "./queries";

/**
 * Changes when the front page has something new to show, and says nothing else.
 * A hash, because the state can hold links of a planned stream.
 */
export function signalOf(stream: Awaited<ReturnType<typeof getStream>>) {
  return createHash("sha256")
    .update(JSON.stringify(stream))
    .digest("base64url")
    .slice(0, 16);
}
