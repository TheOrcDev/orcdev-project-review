import type { Metadata } from "next";
import { Bagel_Fat_One, Onest } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { isAdmin } from "@/lib/admin";
import styles from "./practice.module.css";
import { PracticeMachine } from "./practice-machine";

const bagel = Bagel_Fat_One({
  subsets: ["latin"],
  variable: "--font-bagel",
  weight: "400",
});

const onest = Onest({ subsets: ["latin"], variable: "--font-onest" });

export const metadata: Metadata = {
  robots: { index: false },
  title: "Practice, The Orc Machine",
};

async function Practice() {
  if (!(await isAdmin())) {
    return (
      <p>
        Practice is only for OrcDev.{" "}
        <Link href="/login?callbackURL=/orc-machine/practice" prefetch={false}>
          Sign in
        </Link>
      </p>
    );
  }

  return <PracticeMachine />;
}

/** A rehearsal of the claw. It never reads or changes the real projects. */
export default function PracticePage() {
  return (
    <main className={`${bagel.variable} ${onest.variable} ${styles.page}`}>
      <header className={styles.header}>
        <h1>Practice with the claw</h1>
        <p>
          Every project here is made up. Nothing is picked for real.{" "}
          <Link href="/orc-machine" prefetch={false}>
            Go to the real Orc Machine
          </Link>
        </p>
      </header>
      <Suspense fallback={<p>Loading…</p>}>
        <Practice />
      </Suspense>
    </main>
  );
}
