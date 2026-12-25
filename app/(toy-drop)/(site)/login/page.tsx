import { Suspense } from "react";
import { PackCard } from "@/components/toy-drop/card";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { pageMetadata } from "@/config/site-metadata";
import { VOTING_ENABLED } from "@/config/voting";
import { GitHubSignIn, GitHubSignInButton } from "./github-sign-in";

const text = VOTING_ENABLED
  ? {
      description:
        "Sign in with your GitHub account to vote for your favorite project of each episode.",
      intro: "Sign in with your GitHub account to vote for projects.",
      note: "To vote, your GitHub account needs to be 90+ days old with 3+ public repos.",
      pack: "Reviewed on stream. Waiting for your vote.",
      packTitle: "your-favorite",
      picture: "login",
    }
  : {
      description: "Sign in to OrcDev Project Review with your GitHub account.",
      intro: "One button, with your GitHub account.",
      note: "Submitting a project works without signing in.",
      pack: "Picked by the claw. Reviewed live on stream.",
      packTitle: "your-project",
      picture: "sign-in",
    };

export const metadata = pageMetadata({
  description: text.description,
  picture: { alt: "A painted toy orc in its box", name: text.picture },
  title: "Sign in",
});

export default function LoginPage() {
  return (
    <Page className="items-start md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-center md:gap-14">
      <div className="flex min-w-0 flex-col items-start gap-8">
        <PageHeader intro={text.intro} title="Sign in" />
        <Suspense fallback={<GitHubSignInButton disabled />}>
          <GitHubSignIn />
        </Suspense>
        <p>{text.note}</p>
      </div>
      <PackCard
        className="w-full max-w-80 md:rotate-3 md:justify-self-end"
        description={text.pack}
        headingLevel="h2"
        label="Episode pick"
        orc={2}
        title={text.packTitle}
        tone="coral"
      />
    </Page>
  );
}
