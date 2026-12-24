import Image from "next/image";
import { cn } from "@/lib/utils";

const ORC_COUNT = 4;

/** A painted orc. Decoration only, so it has no alt text. */
export function OrcPicture({
  className,
  orc = 0,
}: {
  className?: string;
  orc?: number;
}) {
  return (
    <Image
      alt=""
      className={cn("block aspect-[.88] w-full object-cover", className)}
      height={800}
      sizes="(max-width: 640px) 90vw, 340px"
      src={`/toy-drop/orc-${(Math.abs(Math.trunc(orc)) % ORC_COUNT) + 1}.webp`}
      width={700}
    />
  );
}
