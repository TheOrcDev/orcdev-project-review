CREATE TABLE "episodes" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"number" integer PRIMARY KEY NOT NULL,
	"starts_at" timestamp,
	"status" text DEFAULT 'planned' NOT NULL,
	"twitch_url" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"x_url" text,
	"youtube_url" text,
	CONSTRAINT "episodes_status" CHECK ("episodes"."status" IN ('planned', 'live', 'ended'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "episodes_one_live" ON "episodes" USING btree ((true)) WHERE "episodes"."status" = 'live';