const TIMEOUT_MS = 8000;

export interface StreamSignal {
  /** The secret word for the Horde pick can be typed now. */
  isWordOpen: boolean;
  /** Changes when the front page has something new to show. */
  page: string;
}

/**
 * Ask this before router.refresh() on a timer: when a refresh fails, the
 * browser leaves the page. Null means no good answer, so stay and ask later.
 */
export async function readStreamSignal(): Promise<StreamSignal | null> {
  try {
    const response = await fetch("/api/stream", {
      // Asks the server each time, and an unchanged answer has no body.
      cache: "no-cache",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
