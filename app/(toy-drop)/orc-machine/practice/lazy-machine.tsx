"use client";

import dynamic from "next/dynamic";

/** Visitors only see a sentence here, so they do not download the machine. */
export const PracticeMachine = dynamic(() =>
  import("./practice-machine").then((file) => file.PracticeMachine)
);
