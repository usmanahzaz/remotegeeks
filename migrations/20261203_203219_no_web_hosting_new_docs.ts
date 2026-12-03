import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_docs_pages_blocks_type" AS ENUM('heading', 'text', 'steps', 'tip', 'code');
  CREATE TABLE "docs_pages_toc" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"anchor_id" varchar,
  	"label" varchar
  );
  
  CREATE TABLE "docs_pages_blocks_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "docs_pages_blocks" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"type" "enum_docs_pages_blocks_type",
  	"anchor_id" varchar,
  	"text" varchar,
  	"label" varchar,
  	"lines" jsonb
  );
  
  CREATE TABLE "docs_pages" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"slug" varchar,
  	"section" varchar,
  	"title" varchar,
  	"lede" varchar
  );
  
  DROP TABLE "home_compare_rows" CASCADE;
  DROP TABLE "web_hosting_hero_panel_stats" CASCADE;
  DROP TABLE "web_hosting_hero_panel_tools" CASCADE;
  DROP TABLE "web_hosting_plans_billing" CASCADE;
  DROP TABLE "web_hosting_performance_items" CASCADE;
  DROP TABLE "web_hosting_wordpress_rows" CASCADE;
  DROP TABLE "web_hosting_email_mailboxes" CASCADE;
  DROP TABLE "web_hosting_management_items" CASCADE;
  DROP TABLE "web_hosting_migration_steps" CASCADE;
  DROP TABLE "web_hosting_faq_items" CASCADE;
  DROP TABLE "web_hosting" CASCADE;
  DROP TABLE "docs_pages_cloud_quick_toc" CASCADE;
  DROP TABLE "docs_pages_cloud_quick_blocks" CASCADE;
  DROP TABLE "docs_pages_web_quick_toc" CASCADE;
  DROP TABLE "docs_pages_web_quick_blocks" CASCADE;
  ALTER TABLE "docs" ADD COLUMN "default_page" varchar;
  ALTER TABLE "docs_pages_toc" ADD CONSTRAINT "docs_pages_toc_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs_pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_blocks_items" ADD CONSTRAINT "docs_pages_blocks_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs_pages_blocks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_blocks" ADD CONSTRAINT "docs_pages_blocks_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs_pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages" ADD CONSTRAINT "docs_pages_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "docs_pages_toc_order_idx" ON "docs_pages_toc" USING btree ("_order");
  CREATE INDEX "docs_pages_toc_parent_id_idx" ON "docs_pages_toc" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_blocks_items_order_idx" ON "docs_pages_blocks_items" USING btree ("_order");
  CREATE INDEX "docs_pages_blocks_items_parent_id_idx" ON "docs_pages_blocks_items" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_blocks_order_idx" ON "docs_pages_blocks" USING btree ("_order");
  CREATE INDEX "docs_pages_blocks_parent_id_idx" ON "docs_pages_blocks" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_order_idx" ON "docs_pages" USING btree ("_order");
  CREATE INDEX "docs_pages_parent_id_idx" ON "docs_pages" USING btree ("_parent_id");
  ALTER TABLE "home" DROP COLUMN "compare_eyebrow";
  ALTER TABLE "home" DROP COLUMN "compare_title";
  ALTER TABLE "home" DROP COLUMN "compare_lead";
  ALTER TABLE "docs_nav_items" DROP COLUMN "key";
  ALTER TABLE "docs" DROP COLUMN "default_item";
  ALTER TABLE "docs" DROP COLUMN "pages_cloud_quick_slug";
  ALTER TABLE "docs" DROP COLUMN "pages_cloud_quick_section";
  ALTER TABLE "docs" DROP COLUMN "pages_cloud_quick_title";
  ALTER TABLE "docs" DROP COLUMN "pages_cloud_quick_lede";
  ALTER TABLE "docs" DROP COLUMN "pages_web_quick_slug";
  ALTER TABLE "docs" DROP COLUMN "pages_web_quick_section";
  ALTER TABLE "docs" DROP COLUMN "pages_web_quick_title";
  ALTER TABLE "docs" DROP COLUMN "pages_web_quick_lede";
  DROP TYPE "public"."enum_web_hosting_hero_panel_tools_icon";
  DROP TYPE "public"."enum_web_hosting_performance_items_icon";
  DROP TYPE "public"."enum_web_hosting_wordpress_rows_tone";
  DROP TYPE "public"."enum_web_hosting_management_items_icon";
  DROP TYPE "public"."enum_docs_pages_cloud_quick_blocks_type";
  DROP TYPE "public"."enum_docs_pages_web_quick_blocks_type";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_web_hosting_hero_panel_tools_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_web_hosting_performance_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_web_hosting_wordpress_rows_tone" AS ENUM('green', 'muted');
  CREATE TYPE "public"."enum_web_hosting_management_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_docs_pages_cloud_quick_blocks_type" AS ENUM('heading', 'text', 'code', 'tip');
  CREATE TYPE "public"."enum_docs_pages_web_quick_blocks_type" AS ENUM('heading', 'text', 'code', 'tip');
  CREATE TABLE "home_compare_rows" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"web" varchar,
  	"cloud" varchar
  );
  
  CREATE TABLE "web_hosting_hero_panel_stats" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"value" varchar,
  	"sub" varchar
  );
  
  CREATE TABLE "web_hosting_hero_panel_tools" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_web_hosting_hero_panel_tools_icon",
  	"label" varchar
  );
  
  CREATE TABLE "web_hosting_plans_billing" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar,
  	"label" varchar,
  	"unit" varchar
  );
  
  CREATE TABLE "web_hosting_performance_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_web_hosting_performance_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "web_hosting_wordpress_rows" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"value" varchar,
  	"tone" "enum_web_hosting_wordpress_rows_tone"
  );
  
  CREATE TABLE "web_hosting_email_mailboxes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"initial" varchar,
  	"address" varchar,
  	"meta" varchar,
  	"accent" boolean
  );
  
  CREATE TABLE "web_hosting_management_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_web_hosting_management_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "web_hosting_migration_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "web_hosting_faq_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"q" varchar,
  	"a" varchar
  );
  
  CREATE TABLE "web_hosting" (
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
  	"hero_panel_domain" varchar,
  	"hero_panel_meta" varchar,
  	"hero_panel_status" varchar,
  	"hero_panel_cpanel_label" varchar,
  	"hero_panel_cpanel_tag" varchar,
  	"plans_eyebrow" varchar,
  	"plans_title" varchar,
  	"plans_lead" varchar,
  	"plans_billing_label" varchar,
  	"plans_default_billing" varchar,
  	"plans_note" varchar,
  	"performance_eyebrow" varchar,
  	"performance_title" varchar,
  	"performance_lead" varchar,
  	"wordpress_label" varchar,
  	"wordpress_title" varchar,
  	"wordpress_text" varchar,
  	"wordpress_toggle_label" varchar,
  	"wordpress_toggle_on" boolean,
  	"email_label" varchar,
  	"email_title" varchar,
  	"email_text" varchar,
  	"email_create" varchar,
  	"management_eyebrow" varchar,
  	"management_title" varchar,
  	"management_lead" varchar,
  	"migration_eyebrow" varchar,
  	"migration_title" varchar,
  	"migration_text" varchar,
  	"migration_cta_label" varchar,
  	"migration_cta_href" varchar,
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
  
  CREATE TABLE "docs_pages_cloud_quick_toc" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"anchor_id" varchar,
  	"label" varchar
  );
  
  CREATE TABLE "docs_pages_cloud_quick_blocks" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"type" "enum_docs_pages_cloud_quick_blocks_type",
  	"anchor_id" varchar,
  	"text" varchar,
  	"lines" jsonb,
  	"label" varchar
  );
  
  CREATE TABLE "docs_pages_web_quick_toc" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"anchor_id" varchar,
  	"label" varchar
  );
  
  CREATE TABLE "docs_pages_web_quick_blocks" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"type" "enum_docs_pages_web_quick_blocks_type",
  	"anchor_id" varchar,
  	"text" varchar,
  	"lines" jsonb,
  	"label" varchar
  );
  
  DROP TABLE "docs_pages_toc" CASCADE;
  DROP TABLE "docs_pages_blocks_items" CASCADE;
  DROP TABLE "docs_pages_blocks" CASCADE;
  DROP TABLE "docs_pages" CASCADE;
  ALTER TABLE "home" ADD COLUMN "compare_eyebrow" varchar;
  ALTER TABLE "home" ADD COLUMN "compare_title" varchar;
  ALTER TABLE "home" ADD COLUMN "compare_lead" varchar;
  ALTER TABLE "docs_nav_items" ADD COLUMN "key" varchar;
  ALTER TABLE "docs" ADD COLUMN "default_item" varchar;
  ALTER TABLE "docs" ADD COLUMN "pages_cloud_quick_slug" varchar;
  ALTER TABLE "docs" ADD COLUMN "pages_cloud_quick_section" varchar;
  ALTER TABLE "docs" ADD COLUMN "pages_cloud_quick_title" varchar;
  ALTER TABLE "docs" ADD COLUMN "pages_cloud_quick_lede" varchar;
  ALTER TABLE "docs" ADD COLUMN "pages_web_quick_slug" varchar;
  ALTER TABLE "docs" ADD COLUMN "pages_web_quick_section" varchar;
  ALTER TABLE "docs" ADD COLUMN "pages_web_quick_title" varchar;
  ALTER TABLE "docs" ADD COLUMN "pages_web_quick_lede" varchar;
  ALTER TABLE "home_compare_rows" ADD CONSTRAINT "home_compare_rows_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_hero_panel_stats" ADD CONSTRAINT "web_hosting_hero_panel_stats_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_hero_panel_tools" ADD CONSTRAINT "web_hosting_hero_panel_tools_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_plans_billing" ADD CONSTRAINT "web_hosting_plans_billing_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_performance_items" ADD CONSTRAINT "web_hosting_performance_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_wordpress_rows" ADD CONSTRAINT "web_hosting_wordpress_rows_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_email_mailboxes" ADD CONSTRAINT "web_hosting_email_mailboxes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_management_items" ADD CONSTRAINT "web_hosting_management_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_migration_steps" ADD CONSTRAINT "web_hosting_migration_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_faq_items" ADD CONSTRAINT "web_hosting_faq_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_cloud_quick_toc" ADD CONSTRAINT "docs_pages_cloud_quick_toc_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_cloud_quick_blocks" ADD CONSTRAINT "docs_pages_cloud_quick_blocks_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_web_quick_toc" ADD CONSTRAINT "docs_pages_web_quick_toc_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_web_quick_blocks" ADD CONSTRAINT "docs_pages_web_quick_blocks_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "home_compare_rows_order_idx" ON "home_compare_rows" USING btree ("_order");
  CREATE INDEX "home_compare_rows_parent_id_idx" ON "home_compare_rows" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_hero_panel_stats_order_idx" ON "web_hosting_hero_panel_stats" USING btree ("_order");
  CREATE INDEX "web_hosting_hero_panel_stats_parent_id_idx" ON "web_hosting_hero_panel_stats" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_hero_panel_tools_order_idx" ON "web_hosting_hero_panel_tools" USING btree ("_order");
  CREATE INDEX "web_hosting_hero_panel_tools_parent_id_idx" ON "web_hosting_hero_panel_tools" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_plans_billing_order_idx" ON "web_hosting_plans_billing" USING btree ("_order");
  CREATE INDEX "web_hosting_plans_billing_parent_id_idx" ON "web_hosting_plans_billing" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_performance_items_order_idx" ON "web_hosting_performance_items" USING btree ("_order");
  CREATE INDEX "web_hosting_performance_items_parent_id_idx" ON "web_hosting_performance_items" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_wordpress_rows_order_idx" ON "web_hosting_wordpress_rows" USING btree ("_order");
  CREATE INDEX "web_hosting_wordpress_rows_parent_id_idx" ON "web_hosting_wordpress_rows" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_email_mailboxes_order_idx" ON "web_hosting_email_mailboxes" USING btree ("_order");
  CREATE INDEX "web_hosting_email_mailboxes_parent_id_idx" ON "web_hosting_email_mailboxes" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_management_items_order_idx" ON "web_hosting_management_items" USING btree ("_order");
  CREATE INDEX "web_hosting_management_items_parent_id_idx" ON "web_hosting_management_items" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_migration_steps_order_idx" ON "web_hosting_migration_steps" USING btree ("_order");
  CREATE INDEX "web_hosting_migration_steps_parent_id_idx" ON "web_hosting_migration_steps" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_faq_items_order_idx" ON "web_hosting_faq_items" USING btree ("_order");
  CREATE INDEX "web_hosting_faq_items_parent_id_idx" ON "web_hosting_faq_items" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_cloud_quick_toc_order_idx" ON "docs_pages_cloud_quick_toc" USING btree ("_order");
  CREATE INDEX "docs_pages_cloud_quick_toc_parent_id_idx" ON "docs_pages_cloud_quick_toc" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_cloud_quick_blocks_order_idx" ON "docs_pages_cloud_quick_blocks" USING btree ("_order");
  CREATE INDEX "docs_pages_cloud_quick_blocks_parent_id_idx" ON "docs_pages_cloud_quick_blocks" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_web_quick_toc_order_idx" ON "docs_pages_web_quick_toc" USING btree ("_order");
  CREATE INDEX "docs_pages_web_quick_toc_parent_id_idx" ON "docs_pages_web_quick_toc" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_web_quick_blocks_order_idx" ON "docs_pages_web_quick_blocks" USING btree ("_order");
  CREATE INDEX "docs_pages_web_quick_blocks_parent_id_idx" ON "docs_pages_web_quick_blocks" USING btree ("_parent_id");
  ALTER TABLE "docs" DROP COLUMN "default_page";
  DROP TYPE "public"."enum_docs_pages_blocks_type";`)
}
