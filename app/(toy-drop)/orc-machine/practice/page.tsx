import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { isAdmin } from "@/lib/admin";
import { getRecord } from "@/server/projects";
import { PracticeMachine } from "./lazy-machine";
import styles from "./practice.module.css";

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

  const { highest } = await getRecord();
  return <PracticeMachine record={highest} />;
}

/** A rehearsal of the claw. Only the record is real, no project is. */
export default function PracticePage() {
  return (
    <main className={styles.page}>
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
