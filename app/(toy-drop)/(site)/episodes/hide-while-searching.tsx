"use client";

import { useQueryState } from "nuqs";
import type { ReactNode } from "react";
import { searchParser } from "./episode-search";

/** Keeps the search results high on a phone, above its keyboard. */
export function HideWhileSearching({ children }: { children: ReactNode }) {
  const [search] = useQueryState("search", searchParser);
  return search.trim() ? null : children;
}
