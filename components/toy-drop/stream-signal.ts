export interface StreamSignal {
  /** The secret word for the Horde pick can be typed now. */
  isWordOpen: boolean;
  /** Changes when the front page has something new to show. */
  page: string;
}

/** For `page`: the server's answer and an open front page both use this. */
export function pageSignal(stream: {
  pickCount: number;
  picks: { id: string }[];
  state: { phase: string };
  waiting: number;
}): string {
  const { pickCount, picks, state, waiting } = stream;
  return [state.phase, picks.at(0)?.id, pickCount, waiting].join();
}

/**
 * What open pages ask instead of loading themselves again. Null when there is
 * no good answer: then the page stays as it is, and the next check tries again.
 * A page that reloads without a connection would be gone.
 */
export async function readStreamSignal(): Promise<StreamSignal | null> {
  try {
    const response = await fetch("/api/stream");
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
