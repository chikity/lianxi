CREATE TABLE "grammar_points" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"display" text NOT NULL,
	"level" integer NOT NULL,
	"frequency" integer NOT NULL,
	"sentence_ids" jsonb NOT NULL,
	"first_seen_level" integer NOT NULL,
	"explanation" text,
	"explanation_provenance" text,
	CONSTRAINT "grammar_points_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE INDEX "grammar_points_level_idx" ON "grammar_points" USING btree ("level");