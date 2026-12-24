import "server-only";
import { isIPv6 } from "node:net";
import { headers } from "next/headers";
import { createRecentLimit, type Place } from "@/lib/recent-limit";

/** Leaves room for several people behind one address. */
const MAX_PER_ADDRESS = 30;
const IPV6_GROUPS = 8;
const IPV6_NETWORK_GROUPS = 4;
const IPV4_IN_IPV6 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;

const takePlace = createRecentLimit(MAX_PER_ADDRESS, 10);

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
 * left. Call `release` when nothing was saved.
 */
export async function reserveSubmission(): Promise<Place | null> {
  const key = await visitorKey();
  return key ? takePlace(key) : { release: () => undefined };
}
