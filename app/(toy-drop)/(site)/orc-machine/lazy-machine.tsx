"use client";

import dynamic from "next/dynamic";

/** Visitors only see the sleeping page, so they do not download the machine. */
export const OrcMachine = dynamic(() =>
  import("./orc-machine").then((file) => file.OrcMachine)
);
