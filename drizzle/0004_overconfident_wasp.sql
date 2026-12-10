ALTER TABLE "sentences" ADD COLUMN "sid" integer;
--> statement-breakpoint
UPDATE "sentences" SET "sid" = sub.rn
FROM (SELECT "id", row_number() OVER (ORDER BY "id") AS rn FROM "sentences") sub
WHERE "sentences"."id" = sub."id";
--> statement-breakpoint
ALTER TABLE "sentences" ALTER COLUMN "sid" SET NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX "sentences_sid_idx" ON "sentences" ("sid");
