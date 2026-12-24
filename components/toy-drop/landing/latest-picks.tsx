import { PackCard } from "../card";
import { Section } from "../page";
import { packTone } from "../tones";
import type { ShownPick } from "./queries";

export function LatestPicks({ picks }: { picks: ShownPick[] }) {
  if (picks.length === 0) {
    return null;
  }

  return (
    <Section aria-labelledby="picks" tone="white">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-x-14 gap-y-4 md:mb-11">
        <h2
          className="text-[clamp(2.125rem,4.3vw,4rem)] leading-none"
          id="picks"
        >
          Get picked, get painted.
        </h2>
        <p className="max-w-[44ch]">
          Every project goes in as plain plastic. The ones the claw picks come
          out painted and boxed.
        </p>
      </div>
      <ul className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-6 md:mx-0 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:p-0 lg:grid-cols-4">
        {picks.map((pick, index) => (
          <li
            className="flex w-[68%] shrink-0 snap-center md:w-auto"
            key={pick.id}
          >
            <PackCard
              className="w-full"
              description={
                pick.description ? (
                  <span className="line-clamp-4">{pick.description}</span>
                ) : null
              }
              href={pick.repoUrl}
              label={pick.label}
              orc={index}
              title={pick.name}
              tone={packTone(index)}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}
