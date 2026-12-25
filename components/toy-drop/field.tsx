"use client";

import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

interface FieldProps {
  /** Set by the field itself, from `hint` and `error`. */
  "aria-describedby"?: never;
  "aria-invalid"?: never;
  /** One message or several. An empty value means the field is fine. */
  error?: string | (string | undefined)[];
  /** Keeps the label for screen readers only, for example on a search box. */
  hideLabel?: boolean;
  hint?: ReactNode;
  label: string;
}

const controlClass =
  "block w-full min-w-0 rounded-xl border-2 border-ink bg-white px-4 py-3 text-[1.0625rem] text-ink placeholder:text-ink/70 disabled:opacity-60 aria-invalid:border-red-dark aria-invalid:bg-[#fff4f2]";

function errorText(error: FieldProps["error"]): string {
  const messages = Array.isArray(error) ? error : [error];
  return [...new Set(messages.filter(Boolean))].join(" ");
}

function useField(id: string | undefined, { error, hint }: FieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const message = errorText(error);
  const describedBy = [
    hint ? `${controlId}-hint` : null,
    message ? `${controlId}-error` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    controlProps: {
      "aria-describedby": describedBy || undefined,
      "aria-invalid": Boolean(message),
      id: controlId,
    },
    message,
  };
}

function FieldFrame({
  children,
  controlId,
  hideLabel,
  hint,
  label,
  message,
}: Omit<FieldProps, "error"> & {
  children: ReactNode;
  controlId: string;
  message: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label
        className={hideLabel ? "sr-only" : "font-bold [overflow-wrap:anywhere]"}
        htmlFor={controlId}
      >
        {label}
      </label>
      {children}
      {hint ? (
        <p className="text-base" id={`${controlId}-hint`}>
          {hint}
        </p>
      ) : null}
      <p
        aria-live="polite"
        className="font-bold text-base text-red-dark empty:hidden"
        id={`${controlId}-error`}
      >
        {message}
      </p>
    </div>
  );
}

export function TextField({
  className,
  error,
  hideLabel,
  hint,
  id,
  label,
  ...props
}: FieldProps & ComponentProps<"input">) {
  const { controlProps, message } = useField(id, { error, hint, label });

  return (
    <FieldFrame
      controlId={controlProps.id}
      hideLabel={hideLabel}
      hint={hint}
      label={label}
      message={message}
    >
      <input
        className={cn(controlClass, className)}
        {...props}
        {...controlProps}
      />
    </FieldFrame>
  );
}

export function TextAreaField({
  className,
  error,
  hideLabel,
  hint,
  id,
  label,
  ...props
}: FieldProps & ComponentProps<"textarea">) {
  const { controlProps, message } = useField(id, { error, hint, label });

  return (
    <FieldFrame
      controlId={controlProps.id}
      hideLabel={hideLabel}
      hint={hint}
      label={label}
      message={message}
    >
      <textarea
        className={cn(controlClass, "min-h-32", className)}
        {...props}
        {...controlProps}
      />
    </FieldFrame>
  );
}
