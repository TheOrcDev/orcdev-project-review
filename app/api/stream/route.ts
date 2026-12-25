import { signalOf } from "@/components/toy-drop/landing/live-signal";
import { getStream } from "@/components/toy-drop/landing/queries";
import type { StreamSignal } from "@/components/toy-drop/stream-signal";
import { isWordOpen } from "@/server/word-open";

/**
 * What open pages ask every few seconds during a stream. The same small answer
 * for everybody, kept as long as getStream(), so viewers cost no database reads.
 */
export async function GET() {
  const [stream, wordOpen] = await Promise.all([getStream(), isWordOpen()]);
  const signal: StreamSignal = { isWordOpen: wordOpen, page: signalOf(stream) };
  return Response.json(signal, {
    headers: {
      // Shared by all viewers for a moment, before it reaches the server.
      "Cache-Control": "public, s-maxage=5, stale-while-revalidate=30",
    },
  });
}
