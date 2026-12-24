/** Worked out on the server, so a wrong clock on a phone does not matter. */
export function secondsUntil(time: string | null): number {
  return time
    ? Math.max(0, Math.ceil((Date.parse(time) - Date.now()) / 1000))
    : 0;
}
