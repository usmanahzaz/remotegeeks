import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_email_plans_tier" AS ENUM('professional', 'business', 'enterprise');
  CREATE TYPE "public"."enum_premium_email_why_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_premium_email_tools_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_premium_email_enterprise_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TABLE "premium_email_hero_points" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "premium_email_hero_inbox_rows" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"initial" varchar,
  	"from" varchar,
  	"subject" varchar,
  	"time" varchar,
  	"unread" boolean
  );
  
  CREATE TABLE "premium_email_plans_billing" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar,
  	"label" varchar,
  	"unit" varchar
  );
  
  CREATE TABLE "premium_email_why_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_premium_email_why_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "premium_email_tools_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_premium_email_tools_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "premium_email_enterprise_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_premium_email_enterprise_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "premium_email_setup_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "premium_email_faq_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"q" varchar,
  	"a" varchar
  );
  
  CREATE TABLE "premium_email" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"meta_title" varchar,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_title_accent" varchar,
  	"hero_lead" varchar,
  	"hero_primary_label" varchar,
  	"hero_primary_href" varchar,
  	"hero_secondary_label" varchar,
  	"hero_secondary_href" varchar,
  	"hero_inbox_domain" varchar,
  	"hero_inbox_badge" varchar,
  	"plans_eyebrow" varchar,
  	"plans_title" varchar,
  	"plans_lead" varchar,
  	"plans_billing_label" varchar,
  	"plans_default_billing" varchar,
  	"plans_cta" varchar,
  	"plans_note" varchar,
  	"plans_empty" varchar,
  	"why_eyebrow" varchar,
  	"why_title" varchar,
  	"why_lead" varchar,
  	"tools_eyebrow" varchar,
  	"tools_title" varchar,
  	"tools_lead" varchar,
  	"enterprise_eyebrow" varchar,
  	"enterprise_title" varchar,
  	"enterprise_lead" varchar,
  	"compare_eyebrow" varchar,
  	"compare_title" varchar,
  	"setup_eyebrow" varchar,
  	"setup_title" varchar,
  	"setup_cta_label" varchar,
  	"setup_cta_href" varchar,
  	"faq_eyebrow" varchar,
  	"faq_title" varchar,
  	"faq_note_before" varchar,
  	"faq_note_link_label" varchar,
  	"faq_note_link_href" varchar,
  	"faq_note_after" varchar,
  	"cta_title" varchar,
  	"cta_text" varchar,
  	"cta_primary_label" varchar,
  	"cta_primary_href" varchar,
  	"cta_secondary_label" varchar,
  	"cta_secondary_href" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "email_plans" ADD COLUMN "tier" "enum_email_plans_tier";
  ALTER TABLE "premium_email_hero_points" ADD CONSTRAINT "premium_email_hero_points_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."premium_email"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "premium_email_hero_inbox_rows" ADD CONSTRAINT "premium_email_hero_inbox_rows_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."premium_email"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "premium_email_plans_billing" ADD CONSTRAINT "premium_email_plans_billing_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."premium_email"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "premium_email_why_items" ADD CONSTRAINT "premium_email_why_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."premium_email"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "premium_email_tools_items" ADD CONSTRAINT "premium_email_tools_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."premium_email"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "premium_email_enterprise_items" ADD CONSTRAINT "premium_email_enterprise_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."premium_email"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "premium_email_setup_steps" ADD CONSTRAINT "premium_email_setup_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."premium_email"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "premium_email_faq_items" ADD CONSTRAINT "premium_email_faq_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."premium_email"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "premium_email_hero_points_order_idx" ON "premium_email_hero_points" USING btree ("_order");
  CREATE INDEX "premium_email_hero_points_parent_id_idx" ON "premium_email_hero_points" USING btree ("_parent_id");
  CREATE INDEX "premium_email_hero_inbox_rows_order_idx" ON "premium_email_hero_inbox_rows" USING btree ("_order");
  CREATE INDEX "premium_email_hero_inbox_rows_parent_id_idx" ON "premium_email_hero_inbox_rows" USING btree ("_parent_id");
  CREATE INDEX "premium_email_plans_billing_order_idx" ON "premium_email_plans_billing" USING btree ("_order");
  CREATE INDEX "premium_email_plans_billing_parent_id_idx" ON "premium_email_plans_billing" USING btree ("_parent_id");
  CREATE INDEX "premium_email_why_items_order_idx" ON "premium_email_why_items" USING btree ("_order");
  CREATE INDEX "premium_email_why_items_parent_id_idx" ON "premium_email_why_items" USING btree ("_parent_id");
  CREATE INDEX "premium_email_tools_items_order_idx" ON "premium_email_tools_items" USING btree ("_order");
  CREATE INDEX "premium_email_tools_items_parent_id_idx" ON "premium_email_tools_items" USING btree ("_parent_id");
  CREATE INDEX "premium_email_enterprise_items_order_idx" ON "premium_email_enterprise_items" USING btree ("_order");
  CREATE INDEX "premium_email_enterprise_items_parent_id_idx" ON "premium_email_enterprise_items" USING btree ("_parent_id");
  CREATE INDEX "premium_email_setup_steps_order_idx" ON "premium_email_setup_steps" USING btree ("_order");
  CREATE INDEX "premium_email_setup_steps_parent_id_idx" ON "premium_email_setup_steps" USING btree ("_parent_id");
  CREATE INDEX "premium_email_faq_items_order_idx" ON "premium_email_faq_items" USING btree ("_order");
  CREATE INDEX "premium_email_faq_items_parent_id_idx" ON "premium_email_faq_items" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "premium_email_hero_points" CASCADE;
  DROP TABLE "premium_email_hero_inbox_rows" CASCADE;
  DROP TABLE "premium_email_plans_billing" CASCADE;
  DROP TABLE "premium_email_why_items" CASCADE;
  DROP TABLE "premium_email_tools_items" CASCADE;
  DROP TABLE "premium_email_enterprise_items" CASCADE;
  DROP TABLE "premium_email_setup_steps" CASCADE;
  DROP TABLE "premium_email_faq_items" CASCADE;
  DROP TABLE "premium_email" CASCADE;
  ALTER TABLE "email_plans" DROP COLUMN "tier";
  DROP TYPE "public"."enum_email_plans_tier";
  DROP TYPE "public"."enum_premium_email_why_items_icon";
  DROP TYPE "public"."enum_premium_email_tools_items_icon";
  DROP TYPE "public"."enum_premium_email_enterprise_items_icon";`)
}
