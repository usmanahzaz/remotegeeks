import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_early_access_interest" AS ENUM('web', 'cloud', 'both', 'agency', 'unsure');
  CREATE TYPE "public"."enum_early_access_status" AS ENUM('new', 'contacted', 'talks', 'signed', 'lost');
  CREATE TABLE "early_access" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"email" varchar NOT NULL,
  	"company" varchar,
  	"interest" "enum_early_access_interest",
  	"message" varchar,
  	"status" "enum_early_access_status" DEFAULT 'new',
  	"notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "coming_soon_perks" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "coming_soon" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"enabled" boolean,
  	"eyebrow" varchar,
  	"title" varchar,
  	"title_accent" varchar,
  	"lead" varchar,
  	"footer_note" varchar,
  	"image_src_id" integer,
  	"image_alt" varchar,
  	"form_title" varchar,
  	"form_text" varchar,
  	"form_name_label" varchar,
  	"form_email_label" varchar,
  	"form_company_label" varchar,
  	"form_interest_label" varchar,
  	"form_message_label" varchar,
  	"form_message_placeholder" varchar,
  	"form_button" varchar,
  	"form_pending" varchar,
  	"form_privacy" varchar,
  	"form_success_title" varchar,
  	"form_success_text" varchar,
  	"form_error" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "early_access_id" integer;
  ALTER TABLE "coming_soon_perks" ADD CONSTRAINT "coming_soon_perks_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."coming_soon"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "coming_soon" ADD CONSTRAINT "coming_soon_image_src_id_media_id_fk" FOREIGN KEY ("image_src_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "early_access_email_idx" ON "early_access" USING btree ("email");
  CREATE INDEX "early_access_updated_at_idx" ON "early_access" USING btree ("updated_at");
  CREATE INDEX "early_access_created_at_idx" ON "early_access" USING btree ("created_at");
  CREATE INDEX "coming_soon_perks_order_idx" ON "coming_soon_perks" USING btree ("_order");
  CREATE INDEX "coming_soon_perks_parent_id_idx" ON "coming_soon_perks" USING btree ("_parent_id");
  CREATE INDEX "coming_soon_image_image_src_idx" ON "coming_soon" USING btree ("image_src_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_early_access_fk" FOREIGN KEY ("early_access_id") REFERENCES "public"."early_access"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_early_access_id_idx" ON "payload_locked_documents_rels" USING btree ("early_access_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "early_access" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "coming_soon_perks" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "coming_soon" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "early_access" CASCADE;
  DROP TABLE "coming_soon_perks" CASCADE;
  DROP TABLE "coming_soon" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_early_access_fk";
  
  DROP INDEX "payload_locked_documents_rels_early_access_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "early_access_id";
  DROP TYPE "public"."enum_early_access_interest";
  DROP TYPE "public"."enum_early_access_status";`)
}
