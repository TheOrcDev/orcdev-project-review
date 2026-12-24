import "server-only";
import { isIPv6 } from "node:net";
import { headers } from "next/headers";

const WINDOW_MS = 10 * 60 * 1000;
/** Leaves room for several people behind one address. */
const MAX_PER_ADDRESS = 30;
const MAX_ADDRESSES = 5000;
const IPV6_GROUPS = 8;
const IPV6_NETWORK_GROUPS = 4;
const IPV4_IN_IPV6 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;

/** Saved submissions per address. In memory, so per server instance. */
const recent = new Map<string, number[]>();

/** One IPv6 connection has a whole /64 of addresses, so they count as one. */
export function addressKey(address: string): string {
  const [, ipv4] = IPV4_IN_IPV6.exec(address) ?? [];
  if (ipv4 || !isIPv6(address)) {
    return ipv4 ?? address;
  }

  // The URL parser writes every spelling of an address the same way.
  const { hostname } = new URL(`http://[${address.split("%")[0]}]`);
  const [start, end] = hostname
    .slice(1, -1)
    .split("::")
    .map((part) => (part ? part.split(":") : []));
  const missing = IPV6_GROUPS - start.length - (end?.length ?? 0);
  return [...start, ...new Array(missing).fill("0"), ...(end ?? [])]
    .slice(0, IPV6_NETWORK_GROUPS)
    .join(":");
}

async function visitorKey(): Promise<string | null> {
  const requestHeaders = await headers();
  const address =
    requestHeaders.get("x-real-ip") ??
    requestHeaders.get("x-forwarded-for")?.split(",")[0].trim();
  return address ? addressKey(address) : null;
}

/**
 * Takes a place for this submission, or returns null when its address has none
 * left. Taken before saving, so many at once cannot slip through. Call
 * `release` when nothing was saved.
 */
export async function reserveSubmission(): Promise<{
  release: () => void;
} | null> {
  const key = await visitorKey();
  if (!key) {
    return { release: () => undefined };
  }

  const now = Date.now();
  const times = (recent.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  if (times.length >= MAX_PER_ADDRESS) {
    return null;
  }

  // Adding it again moves the address to the end, so the oldest go first.
  recent.delete(key);
  recent.set(key, [...times, now]);
  if (recent.size > MAX_ADDRESSES) {
    const [oldest] = recent.keys();
    recent.delete(oldest);
  }

  return {
    release: () => {
      const current = recent.get(key) ?? [];
      const index = current.indexOf(now);
      if (index >= 0) {
        recent.set(key, current.toSpliced(index, 1));
      }
    },
  };
}
