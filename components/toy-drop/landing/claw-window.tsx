import { getImageProps } from "next/image";
import { cn } from "@/lib/utils";
import styles from "./claw-window.module.css";

/** Pictures for a small queue, by the number of toys in the picture. */
const FEW = [0, 1, 2, 3, 4, 5, 9, 20];
const PILE_FROM = 35;
const ABOUT_FROM = 6;
const ABOUT_TWENTY_FROM = 13;

/** Small numbers are shown exactly, bigger ones roughly. */
function toysShown(waiting: number): number | "pile" {
  if (waiting >= PILE_FROM) {
    return "pile";
  }
  if (waiting < ABOUT_FROM) {
    return FEW[waiting];
  }
  return waiting < ABOUT_TWENTY_FROM ? 9 : 20;
}

function altText(toys: number | "pile"): string {
  if (toys === "pile") {
    return "A red spiked toy claw holding a painted orc above a big pile of plain green, blue and yellow orcs";
  }
  if (toys === 0) {
    return "A red spiked toy claw hanging open above an empty box";
  }
  return "A red spiked toy claw hanging open above a few plain plastic orcs";
}

interface PictureProps {
  alt: string;
  className: string;
  height: number;
  name: string;
  /** Widths on a phone and from 768px on. */
  sizes: readonly [phone: string, wide: string];
  /** Another file on a phone, called `name` plus "-tall". */
  tall?: { height: number; width: number };
  width: number;
}

function Picture({ className, name, sizes, tall, ...size }: PictureProps) {
  const shared = {
    alt: size.alt,
    fetchPriority: "high" as const,
    loading: "eager" as const,
    sizes: `(max-width: 767px) ${sizes[0]}, ${sizes[1]}`,
  };
  const { props } = getImageProps({
    ...shared,
    ...size,
    src: `/toy-drop/${name}.webp`,
  });

  return (
    <picture>
      {tall ? (
        <source
          height={tall.height}
          media="(max-width: 767px)"
          sizes={shared.sizes}
          srcSet={
            getImageProps({
              ...shared,
              ...tall,
              src: `/toy-drop/${name}-tall.webp`,
            }).props.srcSet
          }
          width={tall.width}
        />
      ) : null}
      <img
        {...props}
        alt={size.alt}
        className={cn("absolute", className)}
        height={size.height}
        width={size.width}
      />
    </picture>
  );
}

/**
 * The die-cut window in the packaging. The heap and the claw are two pictures
 * of one scene, so the claw can swing. It picks nothing: the painted orc is
 * always the same one (public/toy-drop/claw-orc*.webp) and is no project.
 */
export function ClawWindow({ waiting }: { waiting: number }) {
  const toys = toysShown(waiting);
  const isPile = toys === "pile";

  return (
    <div className="relative mt-[max(6rem,25%)] aspect-[.86] md:mt-16 md:aspect-[1.32]">
      <div className="absolute inset-0 rounded-[1.875rem_1.875rem_4.375rem] bg-[radial-gradient(90%_80%_at_50%_20%,#fff,#d8ecf8)] shadow-[inset_0_0_0_5px_#fff,inset_0_14px_34px_#35607a66,0_2px_0_#fff8] md:rounded-[2.75rem_2.75rem_7.5rem]" />
      {/* Reaches up for the cable, on a phone as far as the margin. Skipped when off screen. */}
      <div className="pointer-events-none absolute inset-x-0 -top-[max(110px,24%)] bottom-0 overflow-hidden rounded-[0_0_4.375rem_1.875rem] [content-visibility:auto] md:-top-[600px] md:rounded-[0_0_7.5rem_2.75rem]">
        <div
          className={cn(
            "absolute bottom-0 md:left-[-6%] md:mb-[-1%] md:aspect-[8/5] md:w-[112%]",
            isPile
              ? "left-[-12%] mb-[-17.4%] aspect-[2/3] w-[124%]"
              : "left-[-45%] mb-[-4.7%] aspect-[8/5] w-[190%]"
          )}
          // New pictures for the new shape, or the old ones stay in it,
          // squeezed, until the new ones have loaded.
          key={isPile ? "pile" : "few"}
        >
          <Picture
            alt={altText(toys)}
            className="inset-0 size-full"
            height={1000}
            name={`heap-${toys}`}
            sizes={isPile ? ["124vw", "62vw"] : ["190vw", "62vw"]}
            tall={isPile ? { height: 1350, width: 900 } : undefined}
            width={1600}
          />
          <div className={cn("absolute inset-0", styles.sway)}>
            <div className={cn("absolute inset-0", styles.bob)}>
              {isPile ? (
                <Picture
                  alt=""
                  className="top-0 left-[32.667%] w-[34.667%] md:left-[40%] md:w-[20%]"
                  height={644}
                  name="claw-orc"
                  sizes={["43vw", "13vw"]}
                  tall={{ height: 746, width: 312 }}
                  width={360}
                />
              ) : (
                <Picture
                  alt=""
                  className="top-0 left-[38.5%] w-[23%]"
                  height={632}
                  name="claw"
                  sizes={["44vw", "15vw"]}
                  width={368}
                />
              )}
              {/* Covers the darker bit of cable in the picture. */}
              <div
                className={cn(
                  "absolute left-1/2 h-[600px] -translate-x-1/2 bg-[linear-gradient(90deg,#7c868c,#e6ecef_45%,#8a949a)]",
                  isPile
                    ? "bottom-[85.4%] w-[1.9%] md:bottom-[98.8%] md:w-[1.2%]"
                    : "bottom-[86.5%] w-[1.2%]"
                )}
              />
            </div>
          </div>
        </div>
      </div>
      <p className="absolute -top-8 -right-2 grid size-[7.625rem] rotate-[9deg] place-content-center bg-red text-center text-white leading-none [clip-path:polygon(50%_0,59%_12%,71%_3%,76%_17%,90%_13%,89%_28%,100%_32%,93%_45%,100%_57%,89%_65%,92%_79%,78%_80%,74%_95%,61%_88%,50%_100%,39%_88%,26%_95%,22%_80%,8%_79%,11%_65%,0_57%,7%_45%,0_32%,11%_28%,10%_13%,24%_17%,29%_3%,41%_12%)] md:-top-11 md:-right-3.5 md:size-[9.875rem]">
        <b className="font-display font-normal text-[2.5rem] leading-[.9] md:text-[3.25rem]">
          {waiting}
        </b>{" "}
        <span className="font-bold text-sm md:text-[1.0625rem]">
          in the queue
        </span>
      </p>
    </div>
  );
}
