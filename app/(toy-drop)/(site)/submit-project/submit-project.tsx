"use client";

import { type ReactNode, Suspense, useState } from "react";
import { flushSync } from "react-dom";
import { PageHeader } from "@/components/toy-drop/page";
import { Skeleton } from "@/components/toy-drop/skeleton";
import { SubmitProjectForm } from "./submit-project-form";
import { SubmitSuccess } from "./submit-success";
import { ToyBox } from "./toy-box";

/** `invite` is for after submitting. It comes from the server, see page.tsx. */
export function SubmitProject({ invite }: { invite: ReactNode }) {
  const [submittedName, setSubmittedName] = useState<string>();

  function submitAnother() {
    // The form has to be on the page before its first field can get focus.
    flushSync(() => setSubmittedName(undefined));
    window.scrollTo({ behavior: "instant", top: 0 });
    document
      .querySelector<HTMLInputElement>('form input[name="name"]')
      ?.focus();
  }

  if (submittedName) {
    return (
      <SubmitSuccess
        invite={invite}
        name={submittedName}
        onSubmitAnother={submitAnother}
      />
    );
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:gap-14">
      <div className="flex min-w-0 flex-col gap-10">
        <PageHeader
          intro="Every stream, the claw grabs open source projects at random and OrcDev reviews them live. No sign-in needed."
          title="Submit your project"
        />
        <ToyBox className="hidden lg:block" />
      </div>
      <Suspense fallback={<Skeleton className="h-[46rem]" />}>
        <SubmitProjectForm onSubmitted={setSubmittedName} />
      </Suspense>
    </div>
  );
}
