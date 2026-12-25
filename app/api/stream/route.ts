import { getStreamSignal } from "@/server/stream-signal";

/** The same small answer for everybody, so it can be shared for a moment. */
export async function GET() {
  return Response.json(await getStreamSignal(), {
    headers: {
      "Cache-Control": "public, s-maxage=5, stale-while-revalidate=30",
    },
  });
}
