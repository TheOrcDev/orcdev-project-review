CREATE TABLE "picks" (
	"archived_at" timestamp,
	"episode_number" integer,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"picked_at" timestamp DEFAULT now() NOT NULL,
	"picked_by" text NOT NULL,
	"pool_size" integer NOT NULL,
	"project" jsonb NOT NULL,
	"project_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"revealed_at" timestamp,
	"rules_version" text NOT NULL,
	"ticket" integer NOT NULL,
	"tickets_total" integer NOT NULL,
	"void_action" text,
	"voided_at" timestamp,
	"void_reason" text,
	CONSTRAINT "picks_request_id_unique" UNIQUE("request_id"),
	CONSTRAINT "picks_void_action" CHECK (("picks"."void_action" IS NULL) = ("picks"."voided_at" IS NULL) AND ("picks"."void_action" IS NULL OR "picks"."void_action" IN ('put_back', 'discard')))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "picks_one_open" ON "picks" USING btree ((true)) WHERE "picks"."revealed_at" IS NULL AND "picks"."voided_at" IS NULL;