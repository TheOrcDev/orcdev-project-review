import { Suspense } from "react";
import { Card } from "@/components/toy-drop/card";
import { OrcPicture } from "@/components/toy-drop/orc-picture";
import { Page, PageHeader } from "@/components/toy-drop/page";
import { pageMetadata } from "@/config/site-metadata";
import { GitHubSignIn, GitHubSignInButton } from "./github-sign-in";

export const metadata = pageMetadata({
  description:
    "Sign in with your GitHub account to vote for your favorite project of each episode.",
  picture: { alt: "A painted toy orc in its box", name: "login" },
  title: "Sign in",
});

export default function LoginPage() {
  return (
    <Page className="items-start md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] md:items-center md:gap-14">
      <div className="flex min-w-0 flex-col items-start gap-8">
        <PageHeader
          intro="Sign in with your GitHub account to vote for projects."
          title="Sign in"
        />
        <Suspense fallback={<GitHubSignInButton disabled />}>
          <GitHubSignIn />
        </Suspense>
        <p>
          To vote, your GitHub account needs to be 90+ days old with 3+ public
          repos.
        </p>
      </div>
      <Card className="hidden md:block" tone="sky">
        <div className="toy-blister">
          <OrcPicture loading="eager" orc={1} />
        </div>
      </Card>
    </Page>
  );
}
