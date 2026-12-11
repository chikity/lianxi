CREATE TABLE "audio_triage" (
	"word_id" integer PRIMARY KEY NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"verdict" text,
	"reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"comment" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audio_triage" ADD CONSTRAINT "audio_triage_word_id_words_id_fk" FOREIGN KEY ("word_id") REFERENCES "public"."words"("id") ON DELETE cascade ON UPDATE no action;