"use client";

import { parseAsString, useQueryState } from "nuqs";
import { type ChangeEvent, type FormEvent, useRef } from "react";
import { TextField } from "@/components/toy-drop/field";

export const searchParser = parseAsString.withDefault("");

/** Enter only closes the phone keyboard: the list already follows the typing. */
function closeKeyboard(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

export function EpisodeSearch() {
  const [search, setSearch] = useQueryState("search", searchParser);
  const form = useRef<HTMLFormElement>(null);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setSearch(event.target.value);
    // On a phone the keyboard covers the results, so move the box to the top.
    if (window.matchMedia("(width < 48rem)").matches) {
      form.current?.scrollIntoView({ block: "start" });
    }
  }

  return (
    <search>
      <form className="scroll-mt-4" onSubmit={closeKeyboard} ref={form}>
        <TextField
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
          hideLabel
          label="Search projects"
          onChange={handleChange}
          placeholder="Project or GitHub name"
          spellCheck={false}
          type="search"
          value={search}
        />
      </form>
    </search>
  );
}
