import Image from "next/image";
import { Badge } from "@/components/toy-drop/badge";
import { cn } from "@/lib/utils";
import styles from "./toy-box.module.css";

/**
 * The window of the toy box. It shows an empty spot for the visitor's toy, or
 * the toy falling in when `dropped`. Decoration only: the page says it in text.
 */
export function ToyBox({
  className,
  dropped = false,
}: {
  className?: string;
  dropped?: boolean;
}) {
  return (
    <div aria-hidden className={cn(styles.box, className)}>
      <div className={styles.window}>
        <div
          className={cn(styles.toy, dropped ? styles.dropped : styles.empty)}
        >
          <Image
            alt=""
            className="block h-auto w-full"
            height={448}
            loading="eager"
            src="/toy-drop/plain-toy.webp"
            width={360}
          />
        </div>
        <Image
          alt=""
          className={cn(styles.pile, dropped && styles.bump)}
          height={420}
          loading="eager"
          sizes="(max-width: 1023px) 120vw, 60vw"
          src="/toy-drop/toy-pile.webp"
          width={1500}
        />
      </div>
      <Badge className={cn(styles.tag, dropped && styles.pop)}>
        {dropped ? "This one is yours" : "Yours goes here"}
      </Badge>
    </div>
  );
}
