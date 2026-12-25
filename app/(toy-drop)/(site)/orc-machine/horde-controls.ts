"use server";

import { getHordeAdmin } from "@/server/horde-queries";
import { secondsUntil } from "../join/seconds-until";

/** What OrcDev's drawer shows about the Horde pick. */
export interface HordeControls {
  entries: number;
  hasWord: boolean;
  isDrawn: boolean;
  isOpen: boolean;
  secondsLeft: number;
}

/**
 * Also asked by the open page. It answers only the admin. This page is on stream, so `inDraw` never reaches it: fewer numbers, fewer
 * hints about who was picked.
 */
export async function getHordeControls(): Promise<HordeControls | null> {
  const state = await getHordeAdmin();
  if (!state) {
    return null;
  }

  const { closesAt, entries, hasWord, isDrawn, isOpen } = state;
  return {
    entries,
    hasWord,
    isDrawn,
    isOpen,
    secondsLeft: isOpen ? secondsUntil(closesAt) : 0,
  };
}
