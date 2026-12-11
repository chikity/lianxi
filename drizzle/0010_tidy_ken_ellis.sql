ALTER TABLE "words" ADD COLUMN "owner_user_id" integer;--> statement-breakpoint
ALTER TABLE "words" ADD CONSTRAINT "words_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "words_owner_idx" ON "words" USING btree ("owner_user_id");