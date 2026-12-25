import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/toy-drop/button";
import { Card } from "@/components/toy-drop/card";
import { auth } from "@/lib/auth";
import { getStreamState } from "@/server/episode-queries";
import { getHordeState, getMyHordeEntry } from "@/server/horde-queries";
import { JoinPanel } from "./join-panel";
import { secondsUntil } from "./seconds-until";
import { WaitForWord } from "./wait-for-word";
import { WordTimeLeft } from "./word-time-left";

/** What to do right now. Public, so it never says anything about picks. */
export async function JoinArea() {
  await connection();
  const loaded = await Promise.all([
    getHordeState(),
    getStreamState(),
    auth.api.getSession({ headers: await headers() }),
    getMyHordeEntry(),
  ]).catch((error: unknown) => {
    console.error("The join page could not load", error);
    return null;
  });

  // Not the error page: this gets better by itself, in time for the word.
  if (!loaded) {
    return (
      <Card className="flex flex-col items-start gap-4">
        <h2 className="text-3xl leading-tight">This did not load.</h2>
        <p>Leave the page open. It tries again by itself.</p>
        <WaitForWord hasFailed />
      </Card>
    );
  }
  const [state, stream, session, entry] = loaded;

  if (entry || (state.isOpen && session)) {
    return (
      <JoinPanel
        projectName={entry?.projectName ?? null}
        secondsLeft={state.isOpen ? secondsUntil(state.closesAt) : 0}
      />
    );
  }

  if (state.isOpen) {
    return (
      <Card className="flex flex-col items-start gap-5">
        <h2 className="text-3xl leading-tight">The word is open.</h2>
        <WordTimeLeft seconds={secondsUntil(state.closesAt)} />
        <p>
          Sign in with GitHub to join in. Your account needs to be 90+ days old
          with 3+ public repos.
        </p>
        <Button asChild size="lg">
          <Link href="/login?callbackURL=/join" prefetch={false}>
            Sign in to join
          </Link>
        </Button>
      </Card>
    );
  }

  const isLive = stream.phase === "live";
  return (
    <Card className="flex flex-col items-start gap-5">
      {state.wasOpened ? (
        <>
          <h2 className="text-3xl leading-tight">
            The word is closed for this stream.
          </h2>
          <p>There is a new word on the next stream.</p>
        </>
      ) : (
        <>
          <h2 className="text-3xl leading-tight">No word is open yet.</h2>
          <p>
            {isLive
              ? "OrcDev is live. Listen for the word: this page opens by itself."
              : "The word comes during a stream. Submit your project now, so it is ready."}
          </p>
        </>
      )}
      <p>
        Every project in the queue has the same chance in all the other picks.
      </p>
      <WaitForWord />
      <Button asChild>
        <Link href="/submit-project">Submit your project</Link>
      </Button>
    </Card>
  );
}
