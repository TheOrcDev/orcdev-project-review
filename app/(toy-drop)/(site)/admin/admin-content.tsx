import { desc } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Card } from "@/components/toy-drop/card";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { db } from "@/db/drizzle";
import { votingRounds } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import { auth } from "@/lib/auth";
import { getRoundStatus, RoundBadge } from "../vote/round-status";
import { CreateRoundForm } from "./create-round-form";
import { getRoundSuggestion } from "./round-suggestion";
import { StreamControls } from "./stream-controls";

const formatDate = (date: Date) =>
  date.toLocaleDateString("en-GB", {
    dateStyle: "medium",
    timeZone: "Europe/Berlin",
  });

export async function AdminContent() {
  await connection();

  if (!(await isAdmin())) {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      redirect("/login?callbackURL=/admin");
    }
    notFound();
  }

  const rounds = await db
    .select()
    .from(votingRounds)
    .orderBy(desc(votingRounds.batch))
    .limit(20);
  const suggestion = await getRoundSuggestion();

  return (
    <Page>
      <PageHeader title="Admin" />

      <StreamControls />

      <div className="grid items-start gap-8 lg:grid-cols-2">
        <CreateRoundForm suggestion={suggestion} />

        {rounds.length > 0 ? (
          <Card>
            <h2 className="mb-2 text-2xl">Latest rounds</h2>
            <ul className="divide-y-2 divide-ink/15">
              {rounds.map((round) => (
                <li
                  className="flex items-center justify-between gap-4 py-4 last:pb-0"
                  key={round.id}
                >
                  <div className="min-w-0">
                    <h3 className="font-bold font-sans [overflow-wrap:anywhere]">
                      {round.title}
                    </h3>
                    <p className="text-base">
                      Episode {round.batch}, {formatDate(round.opensAt)} to{" "}
                      {formatDate(round.closesAt)}
                    </p>
                  </div>
                  <RoundBadge status={getRoundStatus(round)} />
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </Page>
  );
}
