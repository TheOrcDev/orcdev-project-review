const ROLLS = 2 ** 32;

/** An even draw from 0 up to `count`, without `count`. For the browser. */
export function randomIndex(count: number): number {
  if (!Number.isInteger(count) || count < 1 || count > ROLLS) {
    throw new RangeError("Needs a whole number from 1 to 2 ** 32.");
  }
  // The highest rolls would favour the first numbers, so they are rolled again.
  const even = ROLLS - (ROLLS % count);
  const roll = new Uint32Array(1);
  do {
    crypto.getRandomValues(roll);
  } while (roll[0] >= even);
  return roll[0] % count;
}
