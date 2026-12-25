"use client";

import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import type { ComponentProps, MouseEvent } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "toy-button inline-flex max-w-full items-center justify-center gap-2.5 text-center font-display leading-none no-underline",
  {
    defaultVariants: { size: "md", variant: "primary" },
    variants: {
      size: {
        lg: "min-h-16 rounded-[1.25rem] px-8 pt-5 pb-6 text-[1.5rem]",
        md: "min-h-12 rounded-2xl px-6 pt-3 pb-3.5 text-[1.1875rem]",
        sm: "min-h-11 rounded-xl px-4 pt-2 pb-2.5 text-base",
      },
      variant: {
        primary: "bg-linear-to-b from-red to-[#c51613] text-white",
        secondary: "bg-white text-ink [--edge:#17211b]",
      },
    },
  }
);

export type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> &
  (
    | {
        asChild?: false;
        /** Shows a spinner and ignores presses, but keeps keyboard focus. */
        busy?: boolean;
      }
    | {
        /** Put the look on the child instead, for example a Link. */
        asChild: true;
        /** Only for a real button. */
        busy?: never;
        /** Belongs on the child. */
        type?: never;
      }
  );

export function Button({
  asChild = false,
  busy = false,
  children,
  className,
  onClick,
  size,
  type = "button",
  variant,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ size, variant }), className);

  if (asChild) {
    return (
      <Slot className={classes} onClick={onClick} {...props}>
        {children}
      </Slot>
    );
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (busy) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }

  return (
    <button
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      className={classes}
      onClick={handleClick}
      type={type}
      {...props}
    >
      {busy ? (
        <Loader2
          aria-hidden
          className="size-[1.1em] animate-spin motion-reduce:animate-none"
        />
      ) : null}
      {children}
    </button>
  );
}
