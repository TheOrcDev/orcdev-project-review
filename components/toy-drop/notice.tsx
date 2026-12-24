import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const noticeClass = {
  error: "border-red-dark bg-[#fff4f2]",
  info: "border-ink bg-studio",
  success: "border-ink bg-leaf-light",
};

/** A message that stays on the page. Errors are announced at once. */
export function Notice({
  children,
  className,
  title,
  tone = "info",
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  title?: ReactNode;
  tone?: keyof typeof noticeClass;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5 rounded-2xl border-2 px-5 py-4 text-ink",
        noticeClass[tone],
        className
      )}
      role={tone === "error" ? "alert" : undefined}
      {...props}
    >
      {title ? <p className="font-bold">{title}</p> : null}
      {children}
    </div>
  );
}
