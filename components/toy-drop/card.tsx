import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { OrcPicture } from "./orc-picture";
import { TextLink } from "./text-link";
import { type Tone, toneClass } from "./tones";

/** A plain panel, for forms, lists and messages. */
export function Card({
  className,
  tone = "white",
  ...props
}: ComponentProps<"div"> & { tone?: Tone }) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-[1.25rem] p-5 shadow-toy sm:p-8",
        toneClass[tone],
        className
      )}
      {...props}
    />
  );
}

export interface PackCardProps {
  /** Extra content under the description, for example a vote button. */
  children?: ReactNode;
  className?: string;
  description?: ReactNode;
  headingLevel?: "h2" | "h3" | "h4";
  /** Makes the project's name a link. */
  href?: string;
  /** Small line above the toy, for example "Ep. 25, no. 1". */
  label?: ReactNode;
  /** Which painted orc is in the box. Any number works. */
  orc?: number;
  title: string;
  tone?: Tone;
}

/** A picked project as a boxed toy: printed card, hang hole, clear bubble. */
export function PackCard({
  children,
  className,
  description,
  headingLevel: Heading = "h3",
  href,
  label,
  orc = 0,
  title,
  tone = "box",
}: PackCardProps) {
  return (
    <article
      className={cn(
        "relative flex min-w-0 flex-col rounded-[1.25rem] px-5 pt-11 pb-6 shadow-toy",
        toneClass[tone],
        className
      )}
    >
      <span
        aria-hidden
        className="absolute top-4 left-1/2 h-3.5 w-16 -translate-x-1/2 rounded-lg bg-white shadow-[inset_0_2px_3px_#0004]"
      />
      {label ? <p className="font-bold text-[0.9375rem]">{label}</p> : null}
      {/* On phones a full-width card gets a short bubble, a narrow one keeps it. */}
      <div className="@container mt-3 mb-4">
        <div className="toy-blister max-sm:@min-[16.25rem]:h-48 max-sm:@min-[16.25rem]:rounded-t-[4rem]">
          <OrcPicture
            className="max-sm:@min-[16.25rem]:h-full max-sm:@min-[16.25rem]:object-contain"
            orc={orc}
          />
        </div>
      </div>
      <Heading className="text-[1.625rem] leading-[1.1] [overflow-wrap:anywhere]">
        {href ? (
          <TextLink className="font-normal decoration-2" href={href}>
            {title}
          </TextLink>
        ) : (
          title
        )}
      </Heading>
      {description ? (
        <p className="mt-1.5 text-base leading-snug [overflow-wrap:anywhere]">
          {description}
        </p>
      ) : null}
      {children}
    </article>
  );
}
