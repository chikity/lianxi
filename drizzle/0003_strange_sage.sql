CREATE TABLE "sentence_words" (
	"id" serial PRIMARY KEY NOT NULL,
	"sentence_id" text NOT NULL,
	"word_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentences" (
	"id" text PRIMARY KEY NOT NULL,
	"hsk_level" integer NOT NULL,
	"topic" text,
	"sentence_type" text,
	"chinese" text NOT NULL,
	"traditional" text NOT NULL,
	"pinyin_marked" text NOT NULL,
	"pinyin_numbered" text NOT NULL,
	"translation_en" text NOT NULL,
	"tokens" jsonb NOT NULL,
	"grammar_points" jsonb NOT NULL,
	"audio_normal" text,
	"audio_slow" text
);
--> statement-breakpoint
ALTER TABLE "sentence_words" ADD CONSTRAINT "sentence_words_sentence_id_sentences_id_fk" FOREIGN KEY ("sentence_id") REFERENCES "public"."sentences"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentence_words" ADD CONSTRAINT "sentence_words_word_id_words_id_fk" FOREIGN KEY ("word_id") REFERENCES "public"."words"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sentence_words_pair_idx" ON "sentence_words" USING btree ("sentence_id","word_id");--> statement-breakpoint
CREATE INDEX "sentence_words_word_idx" ON "sentence_words" USING btree ("word_id");--> statement-breakpoint
CREATE INDEX "sentences_level_idx" ON "sentences" USING btree ("hsk_level");