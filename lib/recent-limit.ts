import "server-only";

const MINUTE_MS = 60 * 1000;
const MAX_KEYS = 5000;

export interface Place {
  release: () => void;
}

/**
 * At most `max` places per key in this many minutes. In memory, so per server
 * instance. A place is taken before the work, so many at once cannot slip
 * through. Call `release` when the work should not count.
 */
export function createRecentLimit(max: number, minutes: number) {
  const windowMs = minutes * MINUTE_MS;
  const recent = new Map<string, number[]>();

  return (key: string): Place | null => {
    const now = Date.now();
    const times = (recent.get(key) ?? []).filter((at) => now - at < windowMs);
    if (times.length >= max) {
      return null;
    }

    // Adding it again moves the key to the end, so the oldest go first.
    recent.delete(key);
    recent.set(key, [...times, now]);
    if (recent.size > MAX_KEYS) {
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
  };
}
