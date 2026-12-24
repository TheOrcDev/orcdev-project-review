import Link from "next/link";
import { Button } from "../button";
import { Card } from "../card";

/**
 * Leads to /join. The text is true whether or not a word is open right now, so
 * the front page never has to say so. Apart from the Discord column, because
 * joining Discord does not enter anyone.
 */
export function HordePickInvite() {
  return (
    <Card
      className="mt-10 flex flex-col items-start justify-between gap-6 md:mt-14 md:flex-row md:items-center md:gap-12"
      tone="box"
    >
      <div className="flex flex-col gap-3">
        <h3 className="text-[2rem] leading-tight">The Horde pick</h3>
        <p className="max-w-[56ch] font-semibold">
          One pick every stream comes only from makers who joined in. Listen for
          the secret word on stream and type it on this site. Our Discord is
          separate and doesn’t enter you.
        </p>
      </div>
      <Button asChild className="shrink-0" variant="secondary">
        <Link href="/join">How to join in</Link>
      </Button>
    </Card>
  );
}
