"use client";

import {
  parseAsNumberLiteral,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useState } from "react";
import { ClawMachine } from "@/components/claw/claw-machine";
import {
  CLAW_DEFAULTS,
  LENGTHS,
  PACES,
  ROOMS,
  SOUND_SETS,
} from "@/components/claw/settings";
import { Button } from "@/components/toy-drop/button";
import styles from "./practice.module.css";
import { ANSWERS, usePracticePicks } from "./practice-picks";

const SIZES = [0, 1, 12, 60, 150, 300] as const;

/** Kept in the address, so a reload or a shared link keeps the choice. */
const settings = {
  answer: parseAsStringLiteral(ANSWERS).withDefault("works"),
  machine: parseAsStringLiteral(ROOMS).withDefault(CLAW_DEFAULTS.room),
  pick: parseAsStringLiteral(PACES).withDefault("auto"),
  projects: parseAsNumberLiteral(SIZES).withDefault(60),
  seconds: parseAsNumberLiteral(LENGTHS).withDefault(CLAW_DEFAULTS.seconds),
  sounds: parseAsStringLiteral(SOUND_SETS).withDefault(CLAW_DEFAULTS.sounds),
};

interface ChoiceProps<T extends number | string> {
  labels?: Partial<Record<T, string>>;
  legend: string;
  onChoose: (value: T) => void;
  options: readonly T[];
  value: T;
}

function Choice<T extends number | string>({
  labels,
  legend,
  onChoose,
  options,
  value,
}: ChoiceProps<T>) {
  return (
    <fieldset className={styles.choice}>
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option}>
          <input
            checked={option === value}
            name={legend}
            onChange={() => onChoose(option)}
            type="radio"
          />
          {labels?.[option] ?? option}
        </label>
      ))}
    </fieldset>
  );
}

export function PracticeMachine({ record }: { record: number }) {
  const [choice, setChoice] = useQueryStates(settings);
  const [round, setRound] = useState(0);
  const { answer, machine, pick, projects, seconds, sounds } = choice;

  return (
    <>
      <PracticeRound
        answer={answer}
        key={`${projects}-${round}`}
        onRestart={() => setRound(round + 1)}
        pace={pick}
        record={record}
        room={machine}
        seconds={seconds}
        size={projects}
        sounds={sounds}
      />

      <section className={styles.panel}>
        <h2>Other settings</h2>
        <p>The real machine is the open pit, with 12 seconds and punchy.</p>
        <div className={styles.choices}>
          <Choice
            labels={{ cabinet: "Cabinet", pit: "Open pit" }}
            legend="Machine"
            onChoose={(value) => setChoice({ machine: value })}
            options={ROOMS}
            value={machine}
          />
          <Choice
            labels={{ 8: "8 seconds", 12: "12 seconds", 16: "16 seconds" }}
            legend="Long pick"
            onChoose={(value) => setChoice({ seconds: value })}
            options={LENGTHS}
            value={seconds}
          />
          <Choice
            labels={{ punchy: "Punchy", soft: "Soft" }}
            legend="Sounds"
            onChoose={(value) => setChoice({ sounds: value })}
            options={SOUND_SETS}
            value={sounds}
          />
        </div>
      </section>

      <section className={styles.panel}>
        <h2>Try to break it</h2>
        <div className={styles.choices}>
          <Choice
            legend="Projects in the machine"
            onChoose={(value) => setChoice({ projects: value })}
            options={SIZES}
            value={projects}
          />
          <Choice
            labels={{
              auto: "First long, then short",
              long: "Always long",
              short: "Always short",
            }}
            legend="Pick"
            onChoose={(value) => setChoice({ pick: value })}
            options={PACES}
            value={pick}
          />
          <Choice
            labels={{
              fails: "Fails, then works",
              lost: "Picks, but the answer is lost",
              slow: "Slow",
              works: "Works",
            }}
            legend="The server"
            onChoose={(value) => setChoice({ answer: value })}
            options={ANSWERS}
            value={answer}
          />
        </div>
      </section>
    </>
  );
}

interface PracticeRoundProps {
  answer: (typeof ANSWERS)[number];
  onRestart: () => void;
  pace: (typeof PACES)[number];
  record: number;
  room: (typeof ROOMS)[number];
  seconds: number;
  size: number;
  sounds: (typeof SOUND_SETS)[number];
}

/** One box of made-up projects, from full to empty. */
function PracticeRound({
  answer,
  onRestart,
  size,
  ...machine
}: PracticeRoundProps) {
  const { addProject, onReveal, onStart, pool } = usePracticePicks(
    size,
    answer
  );

  return (
    <div className={styles.round}>
      <ClawMachine
        {...machine}
        banner="PRACTICE · made-up projects"
        onReveal={onReveal}
        onStart={onStart}
        pool={pool}
      />
      <div className={styles.actions}>
        <Button onClick={addProject} size="sm" variant="secondary">
          Send in one more project
        </Button>
        <Button onClick={onRestart} size="sm" variant="secondary">
          Fill the box again
        </Button>
      </div>
    </div>
  );
}
