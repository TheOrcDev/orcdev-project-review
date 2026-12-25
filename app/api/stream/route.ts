import { signalOf } from "@/components/toy-drop/landing/live-signal";
import { getStream } from "@/components/toy-drop/landing/queries";
import type { StreamSignal } from "@/components/toy-drop/stream-signal";

/**
 * What open pages ask every few seconds during a stream. The same small answer
 * for everybody, kept as long as getStream(), so viewers cost no database reads.
 */
export async function GET() {
  const signal: StreamSignal = { page: signalOf(await getStream()) };
  return Response.json(signal);
}
