CREATE TABLE "pastes" (
	"id" varchar(32) PRIMARY KEY NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"max_views" integer,
	"view_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "pastes_content_non_empty" CHECK (char_length("pastes"."content") > 0),
	CONSTRAINT "pastes_max_views_positive" CHECK ("pastes"."max_views" IS NULL OR "pastes"."max_views" >= 1),
	CONSTRAINT "pastes_view_count_non_negative" CHECK ("pastes"."view_count" >= 0),
	CONSTRAINT "pastes_view_count_within_max" CHECK ("pastes"."max_views" IS NULL OR "pastes"."view_count" <= "pastes"."max_views")
);
--> statement-breakpoint
CREATE INDEX "pastes_expires_at_idx" ON "pastes" USING btree ("expires_at");