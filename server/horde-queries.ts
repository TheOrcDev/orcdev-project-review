import "server-only";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import { hordeEntries, hordeWords, picks, projects } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import { auth } from "@/lib/auth";
import { isHordeDone, isMissingTable } from "@/server/pick-queries";

// Nothing here reads the secret word itself.

export interface HordeState {
  /** ISO time, or null when no word is open. */
  closesAt: string | null;
  /** Everybody who joined in this stream, picked or not. */
  entries: number;
  isOpen: boolean;
  /** A word was open and is closed now, or it is still open. */
  wasOpened: boolean;
}

export interface HordeAdminState extends HordeState {
  hasWord: boolean;
  /** Joined projects not picked yet. For OrcDev only, never public. */
  inDraw: number;
  isDrawn: boolean;
}

const NOTHING: HordeAdminState = {
  closesAt: null,
  entries: 0,
  hasWord: false,
  inDraw: 0,
  isDrawn: false,
  isOpen: false,
  wasOpened: false,
};

async function readState(): Promise<HordeAdminState> {
  try {
    const { rows } = await db.execute<{
      entries: number;
      has_word: boolean;
      in_draw: number;
      is_drawn: boolean;
      seconds_left: number | null;
      was_opened: boolean;
    }>(sql`
      SELECT
        EXISTS (SELECT 1 FROM ${hordeWords}) AS has_word,
        EXISTS (
          SELECT 1 FROM ${hordeWords} WHERE ${hordeWords.openedAt} IS NOT NULL
        ) AS was_opened,
        (
          SELECT extract(epoch FROM ${hordeWords.closesAt} - now())::float
          FROM ${hordeWords}
          WHERE ${hordeWords.closesAt} > now()
        ) AS seconds_left,
        (
          SELECT count(*)::int FROM ${hordeEntries}
          WHERE ${hordeEntries.archivedAt} IS NULL
        ) AS entries,
        (
          SELECT count(*)::int FROM ${hordeEntries}
          JOIN ${projects} ON ${projects.id} = ${hordeEntries.projectId}
          WHERE ${hordeEntries.archivedAt} IS NULL
            AND ${projects.resetDate} IS NULL
            AND (
              ${projects.deletedAt} IS NULL
              -- OrcDev's screen is on stream: no change before the reveal.
              OR EXISTS (
                SELECT 1 FROM ${picks}
                WHERE ${picks.projectId} = ${projects.id}
                  AND ${picks.revealedAt} IS NULL
                  AND ${picks.voidedAt} IS NULL
              )
            )
        ) AS in_draw,
        ${isHordeDone} AS is_drawn
    `);
    const [row] = rows;
    const secondsLeft = row.seconds_left;

    return {
      closesAt:
        secondsLeft === null
          ? null
          : new Date(Date.now() + secondsLeft * 1000).toISOString(),
      entries: row.entries,
      hasWord: row.has_word,
      inDraw: row.in_draw,
      isDrawn: row.is_drawn,
      isOpen: secondsLeft !== null,
      wasOpened: row.was_opened,
    };
  } catch (error) {
    // Pages must keep working until the tables are created.
    if (isMissingTable(error)) {
      return NOTHING;
    }
    throw error;
  }
}

/** For every page. Never tells whether a joined project was picked. */
export async function getHordeState(): Promise<HordeState> {
  // Reads the session cookies first, so it never runs while prerendering.
  await headers();
  const { closesAt, entries, isOpen, wasOpened } = await readState();
  return { closesAt, entries, isOpen, wasOpened };
}

/** For OrcDev's page. Null for everybody else. */
export async function getHordeAdmin(): Promise<HordeAdminState | null> {
  return (await isAdmin()) ? readState() : null;
}

/** The project the signed-in visitor joined in with this stream. */
export async function getMyHordeEntry(): Promise<{
  projectName: string;
} | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return null;
  }

  try {
    const { rows } = await db.execute<{ name: string }>(sql`
      SELECT ${projects.name} AS name FROM ${hordeEntries}
      JOIN ${projects} ON ${projects.id} = ${hordeEntries.projectId}
      WHERE ${hordeEntries.userId} = ${session.user.id}
        AND ${hordeEntries.archivedAt} IS NULL
    `);
    const [entry] = rows;
    return entry ? { projectName: entry.name } : null;
  } catch (error) {
    if (isMissingTable(error)) {
      return null;
    }
    throw error;
  }
}
