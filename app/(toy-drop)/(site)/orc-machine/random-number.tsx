import { type FormEvent, useState } from "react";
import { Button } from "@/components/toy-drop/button";
import { TextField } from "@/components/toy-drop/field";
import { randomIndex } from "@/lib/random-index";

/** For picks outside the box, for example from a numbered list. */
export function RandomNumber() {
  const [highest, setHighest] = useState("10");
  const [number, setNumber] = useState<number | null>(null);

  function draw(event: FormEvent) {
    event.preventDefault();
    setNumber(randomIndex(Number(highest)) + 1);
  }

  return (
    <form className="flex flex-col items-start gap-3" onSubmit={draw}>
      <h2 className="text-2xl">Random number</h2>
      <TextField
        inputMode="numeric"
        label="From 1 to"
        max={1_000_000}
        min={1}
        onChange={(event) => setHighest(event.target.value)}
        required
        type="number"
        value={highest}
      />
      <Button size="sm" type="submit" variant="secondary">
        Draw a number
      </Button>
      <p className="font-display text-3xl" role="status">
        {number}
      </p>
    </form>
  );
}
