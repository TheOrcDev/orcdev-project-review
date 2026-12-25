"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/toy-drop/button";
import { PageHeader, subheadingClass } from "@/components/toy-drop/page";
import { TextLink } from "@/components/toy-drop/text-link";
import { ToyBox } from "./toy-box";

export function SubmitSuccess({
  name,
  onSubmitAnother,
}: {
  name: string;
  onSubmitAnother: () => void;
}) {
  const heading = useRef<HTMLSpanElement>(null);

  // The form is gone, so bring everyone to the news: eyes, keyboard and
  // screen reader.
  useEffect(() => {
    window.scrollTo({ behavior: "instant", top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,41fr)_minmax(0,59fr)]">
      <PageHeader
        intro="Submission received! Your toy goes in as plain plastic. Get picked, get painted."
        title={
          <span
            className="[overflow-wrap:anywhere] focus:outline-none"
            ref={heading}
            tabIndex={-1}
          >
            {name} is in the box.
          </span>
        }
      />
      <ToyBox className="lg:col-start-2 lg:row-span-2 lg:row-start-1" dropped />
      <div className="flex flex-col items-start gap-6">
        <p>
          Each stream, the claw picks projects at random. If yours comes up,
          OrcDev explores it live, shares feedback and gives it some spotlight
          time.
        </p>
        <div className="flex flex-col gap-2">
          <h2 className={subheadingClass}>While you wait</h2>
          <p>
            Talk about your project with OrcDev and other builders on our
            Discord.
          </p>
        </div>
        <p>
          On stream there is also one{" "}
          <TextLink href="/join">Horde pick</TextLink>, only for makers who join
          in. Listen for the secret word.
        </p>
        <div className="flex flex-wrap items-center gap-x-7 gap-y-5">
          <Button asChild size="lg">
            <a
              href="https://join.thehorde.dev/"
              rel="noopener noreferrer"
              target="_blank"
            >
              Join the Horde
            </a>
          </Button>
          <TextLink href="https://youtube.com/@orcdev">
            Subscribe on YouTube
          </TextLink>
        </div>
        <p className="text-base">
          Subscribers don’t miss it when their project shows up. May your code
          be clean and your stars ever rising.
        </p>
        <Button onClick={onSubmitAnother} variant="secondary">
          Submit another project
        </Button>
      </div>
    </div>
  );
}
