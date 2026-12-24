import "server-only";
import { headers } from "next/headers";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_VISITOR = 10;
const MAX_VISITORS = 5000;
const IPV6_NETWORK_GROUPS = 4;

/** Recent submissions per visitor. Kept in memory, so per server instance. */
const recent = new Map<string, number[]>();

async function visitorKey(): Promise<string | null> {
  const requestHeaders = await headers();
  const address =
    requestHeaders.get("x-real-ip") ??
    requestHeaders.get("x-forwarded-for")?.split(",")[0].trim();
  if (!address) {
    return null;
  }
  // One IPv6 connection has many addresses: use the network part.
  return address.split(":").slice(0, IPV6_NETWORK_GROUPS).join(":");
}

/** Counts this submission. False when the visitor sent too many lately. */
export async function allowSubmission(): Promise<boolean> {
  const key = await visitorKey();
  if (!key) {
    return true;
  }

  const now = Date.now();
  const times = (recent.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  if (times.length >= MAX_PER_VISITOR) {
    return false;
  }

  // Adding it again moves the visitor to the end, so the oldest go first.
  recent.delete(key);
  recent.set(key, [...times, now]);
  if (recent.size > MAX_VISITORS) {
    const [oldest] = recent.keys();
    recent.delete(oldest);
  }
  return true;
}
