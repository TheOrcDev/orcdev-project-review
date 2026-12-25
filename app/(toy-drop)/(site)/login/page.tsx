import { Suspense } from "react";
import { PackCard } from "@/components/toy-drop/card";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { pageMetadata } from "@/config/site-metadata";
import { GitHubSignIn, GitHubSignInButton } from "./github-sign-in";

export const metadata = pageMetadata({
  description:
    "Sign in with your GitHub account to vote for your favorite project or to join in for the Horde pick.",
  picture: { alt: "A painted toy orc in its box", name: "login" },
  title: "Sign in",
});

export default function LoginPage() {
  return (
    <Page className="items-start md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-center md:gap-14">
      <div className="flex min-w-0 flex-col items-start gap-8">
        <PageHeader
          intro="Sign in with your GitHub account to vote or to join in for the Horde pick."
          title="Sign in"
        />
        <Suspense fallback={<GitHubSignInButton disabled />}>
          <GitHubSignIn />
        </Suspense>
        <p>
          For both, your GitHub account needs to be 90+ days old with 3+ public
          repos.
        </p>
      </div>
      <PackCard
        className="w-full max-w-80 md:rotate-3 md:justify-self-end"
        description="Reviewed on stream. Waiting for your vote."
        headingLevel="h2"
        label="Episode pick"
        orc={2}
        title="your-favorite"
        tone="coral"
      />
    </Page>
  );
}
