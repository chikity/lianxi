ALTER TABLE "qa_cases" ADD COLUMN "automated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "qa_cases" ADD COLUMN "seed_version" integer DEFAULT 0 NOT NULL;