import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ─── Existing tables ────────────────────────────────────────────

export const projects = pgTable("projects", {
  createdAt: timestamp("created_at").defaultNow().notNull(),
  deletedAt: timestamp("deleted_at"),
  description: text("description").notNull(),
  githubRepoUrl: text("github_repo_url").unique().notNull(),
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  resetDate: timestamp("reset_date"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  xHandle: text("x_handle"),
});

export const reviewedProjects = pgTable("reviewed_projects", {
  batch: integer("batch").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  description: text("description").notNull(),
  githubRepoUrl: text("github_repo_url").notNull(),
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  xHandle: text("x_handle"),
});

export const previouslySubmittedProjects = pgTable(
  "previously_submitted_projects",
  {
    createdAt: timestamp("created_at").defaultNow().notNull(),
    description: text("description").notNull(),
    githubRepoUrl: text("github_repo_url").unique().notNull(),
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    xHandle: text("x_handle"),
  }
);

export const records = pgTable("records", {
  highestProjectCount: integer("highest_project_count").notNull().default(0),
  id: uuid("id").primaryKey().defaultRandom(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ─── Better Auth tables ─────────────────────────────────────────

export const users = pgTable("users", {
  createdAt: timestamp("created_at").defaultNow().notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  id: text("id").primaryKey(),
  image: text("image"),
  name: text("name").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  id: text("id").primaryKey(),
  ipAddress: text("ip_address"),
  token: text("token").notNull().unique(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
});

export const accounts = pgTable("accounts", {
  accessToken: text("access_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  accountId: text("account_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  id: text("id").primaryKey(),
  idToken: text("id_token"),
  password: text("password"),
  providerId: text("provider_id").notNull(),
  refreshToken: text("refresh_token"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
});

export const verifications = pgTable("verifications", {
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  value: text("value").notNull(),
});

// ─── Voting tables ──────────────────────────────────────────────

export const votingRounds = pgTable("voting_rounds", {
  batch: integer("batch").notNull().unique(),
  closesAt: timestamp("closes_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  id: uuid("id").primaryKey().defaultRandom(),
  livestreamUrl: text("livestream_url"),
  opensAt: timestamp("opens_at").notNull(),
  title: text("title").notNull(),
  winnerId: text("winner_id"),
});

export const votes = pgTable(
  "votes",
  {
    githubAccountAgeDays: integer("github_account_age_days"),
    githubPublicRepos: integer("github_public_repos"),
    githubUsername: text("github_username").notNull(),
    hasStarred: boolean("has_starred").notNull().default(false),
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => reviewedProjects.id),
    roundId: uuid("round_id")
      .notNull()
      .references(() => votingRounds.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    votedAt: timestamp("voted_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("votes_round_user_idx").on(t.roundId, t.userId)]
);

// ─── Picks ──────────────────────────────────────────────────────

/** Copy of the project at pick time: archiving deletes the original row. */
export interface PickedProject {
  description: string;
  githubRepoUrl: string;
  id: string;
  name: string;
  xHandle: string | null;
}

export const picks = pgTable(
  "picks",
  {
    archivedAt: timestamp("archived_at"),
    episodeNumber: integer("episode_number"),
    id: uuid("id").primaryKey().defaultRandom(),
    /** `horde`: drawn only from projects of people who joined in. */
    kind: text("kind", { enum: ["main", "horde"] })
      .default("main")
      .notNull(),
    pickedAt: timestamp("picked_at").defaultNow().notNull(),
    pickedBy: text("picked_by").notNull(),
    poolSize: integer("pool_size").notNull(),
    project: jsonb("project").$type<PickedProject>().notNull(),
    // No foreign key: archiving deletes projects, the pick stays.
    projectId: uuid("project_id").notNull(),
    // Sent by the page, so repeating a request returns the same pick.
    requestId: uuid("request_id").notNull().unique(),
    revealedAt: timestamp("revealed_at"),
    rulesVersion: text("rules_version").notNull(),
    ticket: integer("ticket").notNull(),
    ticketsTotal: integer("tickets_total").notNull(),
    voidAction: text("void_action", { enum: ["put_back", "discard"] }),
    voidedAt: timestamp("voided_at"),
    voidReason: text("void_reason"),
  },
  (t) => [
    // At most one pick may be open (neither revealed nor voided).
    uniqueIndex("picks_one_open")
      .on(sql`(true)`)
      .where(sql`${t.revealedAt} IS NULL AND ${t.voidedAt} IS NULL`),
    // At most one Horde pick per stream, not counting undone ones.
    uniqueIndex("picks_one_horde")
      .on(sql`(true)`)
      .where(
        sql`${t.kind} = 'horde' AND ${t.voidedAt} IS NULL AND ${t.archivedAt} IS NULL`
      ),
    check("picks_kind", sql`${t.kind} IN ('main', 'horde')`),
    check(
      "picks_void_action",
      sql`(${t.voidAction} IS NULL) = (${t.voidedAt} IS NULL) AND (${t.voidAction} IS NULL OR ${t.voidAction} IN ('put_back', 'discard'))`
    ),
  ]
);

// ─── Horde pick ─────────────────────────────────────────────────

/** This stream's secret word. One row; archiving removes it. */
export const hordeWords = pgTable(
  "horde_words",
  {
    closesAt: timestamp("closes_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    id: uuid("id").primaryKey().defaultRandom(),
    // Empty while the word is only prepared.
    openedAt: timestamp("opened_at"),
    // Secret until it opens. Only getOpenHordeWord() may return it; never log it.
    word: text("word").notNull(),
  },
  (t) => [
    uniqueIndex("horde_words_one").on(sql`(true)`),
    check(
      "horde_words_open",
      sql`(${t.openedAt} IS NULL) = (${t.closesAt} IS NULL)`
    ),
  ]
);

/** Projects in the draw for the Horde pick. */
export const hordeEntries = pgTable(
  "horde_entries",
  {
    archivedAt: timestamp("archived_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    episodeNumber: integer("episode_number"),
    id: uuid("id").primaryKey().defaultRandom(),
    // No foreign key: archiving deletes projects.
    projectId: uuid("project_id").notNull(),
    // Who joined in. Archiving empties it.
    userId: text("user_id"),
    way: text("way", { enum: ["secret_word"] }).notNull(),
  },
  (t) => [
    // Per stream: one entry per project and one per person.
    uniqueIndex("horde_entries_one_per_project")
      .on(t.projectId)
      .where(sql`${t.archivedAt} IS NULL`),
    uniqueIndex("horde_entries_one_per_person")
      .on(t.userId)
      .where(sql`${t.archivedAt} IS NULL`),
    check(
      "horde_entries_archived",
      sql`${t.archivedAt} IS NULL OR ${t.userId} IS NULL`
    ),
  ]
);

// ─── Episodes ───────────────────────────────────────────────────

/** The one place for stream details. Same number as `batch` elsewhere. */
export const episodes = pgTable(
  "episodes",
  {
    createdAt: timestamp("created_at").defaultNow().notNull(),
    number: integer("number").primaryKey(),
    // Empty until a date is set, and for old episodes without one.
    startsAt: timestamp("starts_at"),
    status: text("status", { enum: ["planned", "live", "ended"] })
      .default("planned")
      .notNull(),
    twitchUrl: text("twitch_url"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    xUrl: text("x_url"),
    youtubeUrl: text("youtube_url"),
  },
  (t) => [
    // At most one episode may be live.
    uniqueIndex("episodes_one_live")
      .on(sql`(true)`)
      .where(sql`${t.status} = 'live'`),
    check("episodes_status", sql`${t.status} IN ('planned', 'live', 'ended')`),
  ]
);

// ─── Types ──────────────────────────────────────────────────────

export type SelectProject = typeof projects.$inferSelect;
export type InsertProject = typeof projects.$inferInsert;
export type SelectReviewedProject = typeof reviewedProjects.$inferSelect;
export type InsertReviewedProject = typeof reviewedProjects.$inferInsert;
export type SelectVotingRound = typeof votingRounds.$inferSelect;
export type SelectVote = typeof votes.$inferSelect;
export type SelectPick = typeof picks.$inferSelect;
export type SelectEpisode = typeof episodes.$inferSelect;

export const schema = {
  accounts,
  episodes,
  hordeEntries,
  hordeWords,
  picks,
  previouslySubmittedProjects,
  projects,
  records,
  reviewedProjects,
  sessions,
  users,
  verifications,
  votes,
  votingRounds,
};
