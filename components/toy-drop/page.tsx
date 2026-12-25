import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { type Tone, toneClass } from "./tones";

const containerClass = "mx-auto w-full max-w-[90rem] px-5 md:px-12";

/** Headings of the big parts of a page. */
export const sectionHeadingClass =
  "text-[clamp(2.125rem,4.3vw,4rem)] leading-none";

/** Headings of smaller parts, below a page title or a section heading. */
export const subheadingClass = "text-[2rem] leading-tight";

const widthClass = {
  narrow: "max-w-[44rem]",
  wide: "",
};

/** The main area of an inner page. */
export function Page({
  children,
  className,
  width = "wide",
  ...props
}: ComponentProps<"main"> & { width?: keyof typeof widthClass }) {
  return (
    <main className={cn(containerClass, "pt-8 pb-20 md:pt-12")} {...props}>
      <div className={cn("flex flex-col gap-8", widthClass[width], className)}>
        {children}
      </div>
    </main>
  );
}

export function PageHeader({
  children,
  intro,
  title,
}: {
  /** Actions or a badge under the intro. */
  children?: ReactNode;
  intro?: ReactNode;
  title: ReactNode;
}) {
  return (
    <header className="flex min-w-0 flex-col items-start gap-4">
      <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] leading-[.98]">{title}</h1>
      {intro ? <p className="max-w-[44ch] text-xl">{intro}</p> : null}
      {children}
    </header>
  );
}

/** A full-width coloured band, for pages made of several parts. */
export function Section({
  children,
  className,
  tone = "box",
  ...props
}: ComponentProps<"section"> & { tone?: Tone }) {
  return (
    <section className={toneClass[tone]} {...props}>
      <div className={cn(containerClass, "py-14 md:py-20", className)}>
        {children}
      </div>
    </section>
  );
}
