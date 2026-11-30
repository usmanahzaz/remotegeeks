import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_launchpad_settings_infra_providers" AS ENUM('google_cloud', 'aws');
  CREATE TYPE "public"."enum_launchpad_ways_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_launchpad_how_steps_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_launchpad_infrastructure_points_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_launchpad_features_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  ALTER TYPE "public"."enum_plans_product" ADD VALUE 'launchpad';
  CREATE TABLE "launchpad_settings_infra_providers" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_launchpad_settings_infra_providers",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "launchpad_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "launchpad_deploy_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "launchpad_ways_items_lines" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "launchpad_ways_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_launchpad_ways_items_icon",
  	"label" varchar,
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "launchpad_how_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_launchpad_how_steps_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "launchpad_frameworks_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"mono" varchar,
  	"label" varchar
  );
  
  CREATE TABLE "launchpad_assistant_points" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "launchpad_assistant_log_lines" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "launchpad_infrastructure_points" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_launchpad_infrastructure_points_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "launchpad_features_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_launchpad_features_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "launchpad_faq_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"q" varchar,
  	"a" varchar
  );
  
  CREATE TABLE "launchpad" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"meta_title" varchar,
  	"meta_description" varchar,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_title_accent" varchar,
  	"hero_lead" varchar,
  	"hero_primary_label" varchar,
  	"hero_primary_href" varchar,
  	"hero_secondary_label" varchar,
  	"hero_secondary_href" varchar,
  	"hero_note" varchar,
  	"deploy_app" varchar,
  	"deploy_branch" varchar,
  	"deploy_commit" varchar,
  	"deploy_url" varchar,
  	"deploy_status" varchar,
  	"ways_eyebrow" varchar,
  	"ways_title" varchar,
  	"ways_lead" varchar,
  	"how_eyebrow" varchar,
  	"how_title" varchar,
  	"frameworks_eyebrow" varchar,
  	"frameworks_title" varchar,
  	"frameworks_lead" varchar,
  	"assistant_eyebrow" varchar,
  	"assistant_title" varchar,
  	"assistant_lead" varchar,
  	"assistant_app" varchar,
  	"assistant_failed_step" varchar,
  	"assistant_question" varchar,
  	"assistant_answer" varchar,
  	"assistant_proposal" varchar,
  	"assistant_apply_label" varchar,
  	"assistant_dismiss_label" varchar,
  	"infrastructure_eyebrow" varchar,
  	"infrastructure_title" varchar,
  	"infrastructure_lead" varchar,
  	"infrastructure_providers_label" varchar,
  	"infrastructure_cert_note" varchar,
  	"features_eyebrow" varchar,
  	"features_title" varchar,
  	"pricing_eyebrow" varchar,
  	"pricing_title" varchar,
  	"pricing_lead" varchar,
  	"pricing_unit" varchar,
  	"pricing_empty_title" varchar,
  	"pricing_empty_text" varchar,
  	"pricing_empty_cta_label" varchar,
  	"pricing_empty_cta_href" varchar,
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
  
  ALTER TABLE "launchpad_settings_infra_providers" ADD CONSTRAINT "launchpad_settings_infra_providers_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."launchpad_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_deploy_steps" ADD CONSTRAINT "launchpad_deploy_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_ways_items_lines" ADD CONSTRAINT "launchpad_ways_items_lines_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad_ways_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_ways_items" ADD CONSTRAINT "launchpad_ways_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_how_steps" ADD CONSTRAINT "launchpad_how_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_frameworks_items" ADD CONSTRAINT "launchpad_frameworks_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_assistant_points" ADD CONSTRAINT "launchpad_assistant_points_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_assistant_log_lines" ADD CONSTRAINT "launchpad_assistant_log_lines_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_infrastructure_points" ADD CONSTRAINT "launchpad_infrastructure_points_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_features_items" ADD CONSTRAINT "launchpad_features_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_faq_items" ADD CONSTRAINT "launchpad_faq_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."launchpad"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "launchpad_settings_infra_providers_order_idx" ON "launchpad_settings_infra_providers" USING btree ("order");
  CREATE INDEX "launchpad_settings_infra_providers_parent_idx" ON "launchpad_settings_infra_providers" USING btree ("parent_id");
  CREATE INDEX "launchpad_deploy_steps_order_idx" ON "launchpad_deploy_steps" USING btree ("_order");
  CREATE INDEX "launchpad_deploy_steps_parent_id_idx" ON "launchpad_deploy_steps" USING btree ("_parent_id");
  CREATE INDEX "launchpad_ways_items_lines_order_idx" ON "launchpad_ways_items_lines" USING btree ("_order");
  CREATE INDEX "launchpad_ways_items_lines_parent_id_idx" ON "launchpad_ways_items_lines" USING btree ("_parent_id");
  CREATE INDEX "launchpad_ways_items_order_idx" ON "launchpad_ways_items" USING btree ("_order");
  CREATE INDEX "launchpad_ways_items_parent_id_idx" ON "launchpad_ways_items" USING btree ("_parent_id");
  CREATE INDEX "launchpad_how_steps_order_idx" ON "launchpad_how_steps" USING btree ("_order");
  CREATE INDEX "launchpad_how_steps_parent_id_idx" ON "launchpad_how_steps" USING btree ("_parent_id");
  CREATE INDEX "launchpad_frameworks_items_order_idx" ON "launchpad_frameworks_items" USING btree ("_order");
  CREATE INDEX "launchpad_frameworks_items_parent_id_idx" ON "launchpad_frameworks_items" USING btree ("_parent_id");
  CREATE INDEX "launchpad_assistant_points_order_idx" ON "launchpad_assistant_points" USING btree ("_order");
  CREATE INDEX "launchpad_assistant_points_parent_id_idx" ON "launchpad_assistant_points" USING btree ("_parent_id");
  CREATE INDEX "launchpad_assistant_log_lines_order_idx" ON "launchpad_assistant_log_lines" USING btree ("_order");
  CREATE INDEX "launchpad_assistant_log_lines_parent_id_idx" ON "launchpad_assistant_log_lines" USING btree ("_parent_id");
  CREATE INDEX "launchpad_infrastructure_points_order_idx" ON "launchpad_infrastructure_points" USING btree ("_order");
  CREATE INDEX "launchpad_infrastructure_points_parent_id_idx" ON "launchpad_infrastructure_points" USING btree ("_parent_id");
  CREATE INDEX "launchpad_features_items_order_idx" ON "launchpad_features_items" USING btree ("_order");
  CREATE INDEX "launchpad_features_items_parent_id_idx" ON "launchpad_features_items" USING btree ("_parent_id");
  CREATE INDEX "launchpad_faq_items_order_idx" ON "launchpad_faq_items" USING btree ("_order");
  CREATE INDEX "launchpad_faq_items_parent_id_idx" ON "launchpad_faq_items" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "launchpad_settings_infra_providers" CASCADE;
  DROP TABLE "launchpad_settings" CASCADE;
  DROP TABLE "launchpad_deploy_steps" CASCADE;
  DROP TABLE "launchpad_ways_items_lines" CASCADE;
  DROP TABLE "launchpad_ways_items" CASCADE;
  DROP TABLE "launchpad_how_steps" CASCADE;
  DROP TABLE "launchpad_frameworks_items" CASCADE;
  DROP TABLE "launchpad_assistant_points" CASCADE;
  DROP TABLE "launchpad_assistant_log_lines" CASCADE;
  DROP TABLE "launchpad_infrastructure_points" CASCADE;
  DROP TABLE "launchpad_features_items" CASCADE;
  DROP TABLE "launchpad_faq_items" CASCADE;
  DROP TABLE "launchpad" CASCADE;
  ALTER TABLE "plans" ALTER COLUMN "product" SET DATA TYPE text;
  DROP TYPE "public"."enum_plans_product";
  CREATE TYPE "public"."enum_plans_product" AS ENUM('web', 'cloud');
  ALTER TABLE "plans" ALTER COLUMN "product" SET DATA TYPE "public"."enum_plans_product" USING "product"::"public"."enum_plans_product";
  DROP TYPE "public"."enum_launchpad_settings_infra_providers";
  DROP TYPE "public"."enum_launchpad_ways_items_icon";
  DROP TYPE "public"."enum_launchpad_how_steps_icon";
  DROP TYPE "public"."enum_launchpad_infrastructure_points_icon";
  DROP TYPE "public"."enum_launchpad_features_items_icon";`)
}
