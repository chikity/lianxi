CREATE TABLE "hanzi" (
	"id" serial PRIMARY KEY NOT NULL,
	"char" text NOT NULL,
	"traditional" text,
	"readings" jsonb NOT NULL,
	"meanings" jsonb NOT NULL,
	"stroke_count" integer NOT NULL,
	"stroke_data" jsonb,
	"hsk_min_level" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mastery_states" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"term_type" text NOT NULL,
	"term_id" integer NOT NULL,
	"vector" text NOT NULL,
	"level" integer DEFAULT 0 NOT NULL,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_studied_at" timestamp with time zone,
	"introduced_at" timestamp with time zone,
	"correct_count" integer DEFAULT 0 NOT NULL,
	"wrong_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "question_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"term_type" text NOT NULL,
	"term_id" integer NOT NULL,
	"vector" text NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"correct" boolean NOT NULL,
	"given" text,
	"mastery_before" integer NOT NULL,
	"mastery_after" integer NOT NULL,
	"session_id" integer
);
--> statement-breakpoint
CREATE TABLE "quiz_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"schedule_id" integer NOT NULL,
	"queue" jsonb NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schedule_terms" (
	"id" serial PRIMARY KEY NOT NULL,
	"schedule_id" integer NOT NULL,
	"term_id" integer NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schedules" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"term_type" text NOT NULL,
	"settings" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"xp" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "words" (
	"id" serial PRIMARY KEY NOT NULL,
	"simplified" text NOT NULL,
	"traditional" text NOT NULL,
	"pinyin_num" text NOT NULL,
	"pinyin_marked" text NOT NULL,
	"tones" jsonb NOT NULL,
	"definitions" jsonb NOT NULL,
	"hsk_level" integer NOT NULL,
	"frequency_rank" integer
);
--> statement-breakpoint
ALTER TABLE "mastery_states" ADD CONSTRAINT "mastery_states_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_logs" ADD CONSTRAINT "question_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_sessions" ADD CONSTRAINT "quiz_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_sessions" ADD CONSTRAINT "quiz_sessions_schedule_id_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_terms" ADD CONSTRAINT "schedule_terms_schedule_id_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hanzi_char_idx" ON "hanzi" USING btree ("char");--> statement-breakpoint
CREATE UNIQUE INDEX "mastery_user_term_vector_idx" ON "mastery_states" USING btree ("user_id","term_type","term_id","vector");--> statement-breakpoint
CREATE INDEX "mastery_due_idx" ON "mastery_states" USING btree ("user_id","due_at");--> statement-breakpoint
CREATE INDEX "schedule_terms_schedule_idx" ON "schedule_terms" USING btree ("schedule_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "words_simplified_pinyin_idx" ON "words" USING btree ("simplified","pinyin_num");