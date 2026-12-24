CREATE TABLE "horde_entries" (
	"archived_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"episode_number" integer,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" text,
	"way" text NOT NULL,
	CONSTRAINT "horde_entries_archived" CHECK ("horde_entries"."archived_at" IS NULL OR "horde_entries"."user_id" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "horde_words" (
	"closes_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opened_at" timestamp,
	"word" text NOT NULL,
	CONSTRAINT "horde_words_open" CHECK (("horde_words"."opened_at" IS NULL) = ("horde_words"."closes_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "picks" ADD COLUMN "kind" text DEFAULT 'main' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "horde_entries_one_per_project" ON "horde_entries" USING btree ("project_id") WHERE "horde_entries"."archived_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "horde_entries_one_per_person" ON "horde_entries" USING btree ("user_id") WHERE "horde_entries"."archived_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "horde_words_one" ON "horde_words" USING btree ((true));--> statement-breakpoint
CREATE UNIQUE INDEX "picks_one_horde" ON "picks" USING btree ((true)) WHERE "picks"."kind" = 'horde' AND "picks"."voided_at" IS NULL AND "picks"."archived_at" IS NULL;--> statement-breakpoint
ALTER TABLE "picks" ADD CONSTRAINT "picks_kind" CHECK ("picks"."kind" IN ('main', 'horde'));