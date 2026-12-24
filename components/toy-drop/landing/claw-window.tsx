import { getImageProps } from "next/image";
import { cn } from "@/lib/utils";
import { ClawStage } from "./claw-stage";
import type { ToysShown } from "./live-claw";

/** Stills for a small queue, by the number of toys in the picture. */
const FEW = [0, 1, 2, 3, 4, 5, 9, 20];
const PILE_FROM = 35;
const ABOUT_FROM = 6;
const ABOUT_TWENTY_FROM = 13;

/** Small numbers are shown exactly, bigger ones roughly. */
function toysShown(waiting: number): ToysShown {
  if (waiting >= PILE_FROM) {
    return "pile";
  }
  if (waiting < ABOUT_FROM) {
    return FEW[waiting];
  }
  return waiting < ABOUT_TWENTY_FROM ? 9 : 20;
}

function altText(toys: ToysShown): string {
  if (toys === "pile") {
    return "A red spiked toy claw lifting a painted orc out of a big pile of plain green, blue and yellow orcs";
  }
  if (toys === 0) {
    return "A red spiked toy claw hanging open above an empty box";
  }
  return "A red spiked toy claw hanging open above a few plain plastic orcs";
}

/** The die-cut window in the packaging, with a still of the claw. */
export function ClawWindow({ waiting }: { waiting: number }) {
  const toys = toysShown(waiting);
  const isPile = toys === "pile";
  const shared = {
    alt: altText(toys),
    fetchPriority: "high" as const,
    loading: "eager" as const,
    sizes: isPile
      ? "(max-width: 767px) 124vw, 62vw"
      : "(max-width: 767px) 190vw, 62vw",
  };
  const { props: wide } = getImageProps({
    ...shared,
    height: 1000,
    src: `/toy-drop/claw-${toys}.webp`,
    width: 1600,
  });
  const { props: tall } = getImageProps({
    ...shared,
    height: 1350,
    src: "/toy-drop/claw-pile-tall.webp",
    width: 900,
  });

  return (
    <div className="relative mt-24 aspect-[.86] md:mt-16 md:aspect-[1.32]">
      <div className="absolute inset-0 rounded-[1.875rem_1.875rem_4.375rem] bg-[radial-gradient(90%_80%_at_50%_20%,#fff,#d8ecf8)] shadow-[inset_0_0_0_5px_#fff,inset_0_14px_34px_#35607a66,0_2px_0_#fff8] md:rounded-[2.75rem_2.75rem_7.5rem]" />
      <ClawStage toys={toys}>
        <picture
          className={cn(
            "absolute inset-x-0 bottom-0 block h-full [clip-path:inset(-110px_0_0_0_round_0_0_4.375rem_1.875rem)] md:h-auto md:[clip-path:inset(-600px_0_0_0_round_0_0_7.5rem_2.75rem)]",
            "md:before:absolute md:before:bottom-[98%] md:before:left-1/2 md:before:h-[600px] md:before:-translate-x-1/2 md:before:bg-[linear-gradient(90deg,#7c868c,#e6ecef_45%,#8a949a)]",
            isPile ? "md:before:w-[1%]" : "md:before:w-[.9%]"
          )}
        >
          {isPile ? (
            <source
              height={tall.height}
              media="(max-width: 767px)"
              srcSet={tall.srcSet}
              width={tall.width}
            />
          ) : null}
          <img
            {...wide}
            alt={shared.alt}
            className={cn(
              "absolute block max-w-none md:relative md:bottom-0 md:mx-[-6%] md:mb-[-1%] md:w-[112%]",
              isPile
                ? "bottom-[-15%] mx-[-12%] w-[124%]"
                : "bottom-[-4%] mx-[-45%] w-[190%]"
            )}
            height={wide.height}
            width={wide.width}
          />
        </picture>
      </ClawStage>
      <p className="absolute -top-8 -right-2 grid size-[7.625rem] rotate-[9deg] place-content-center bg-red text-center text-white leading-none [clip-path:polygon(50%_0,59%_12%,71%_3%,76%_17%,90%_13%,89%_28%,100%_32%,93%_45%,100%_57%,89%_65%,92%_79%,78%_80%,74%_95%,61%_88%,50%_100%,39%_88%,26%_95%,22%_80%,8%_79%,11%_65%,0_57%,7%_45%,0_32%,11%_28%,10%_13%,24%_17%,29%_3%,41%_12%)] md:-top-11 md:-right-3.5 md:size-[9.875rem]">
        <b className="font-display font-normal text-[2.5rem] leading-[.9] md:text-[3.25rem]">
          {waiting}
        </b>{" "}
        <span className="font-bold text-[0.8125rem] md:text-[0.9375rem]">
          in the queue
        </span>
      </p>
    </div>
  );
}
