"use client";

import { type FormEvent, useState } from "react";
import { randomIndex } from "@/lib/random-index";
import { Button } from "./ui/8bit/button";
import { Input } from "./ui/8bit/input";
import { Label } from "./ui/label";

export function RandomNumber() {
  const [totalProjects, setTotalProjects] = useState("10");
  const [randomNumber, setRandomNumber] = useState<number | null>(null);

  function draw(event: FormEvent) {
    event.preventDefault();
    setRandomNumber(randomIndex(Number(totalProjects)) + 1);
  }

  return (
    <form
      className="flex flex-col items-center justify-center gap-4"
      onSubmit={draw}
    >
      <div className="flex w-full max-w-xs flex-col gap-2">
        <Label htmlFor="total-projects">Total projects</Label>
        <Input
          id="total-projects"
          max={1_000_000}
          min={1}
          onChange={(e) => setTotalProjects(e.target.value)}
          required
          type="number"
          value={totalProjects}
        />
      </div>

      <Button type="submit">Generate Random Number</Button>

      {randomNumber === null ? null : <h2>Random Number: {randomNumber}</h2>}
    </form>
  );
}
