import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Home page rework (December 2026): products that can be ordered today, Launchpad templates, the assistant, latest
 * articles. Additive only: the old home sections (dashboard, stack, customers, deploy steps, AI band, infrastructure,
 * Cloud Hosting pricing tab) keep their tables and columns, unused, so nothing saved is lost and older code still runs.
 * Also adds the "mic" icon (added to the icon list with voice input) to the icon enums.
 * The passkeys foreign key is left as its own migration made it (ON DELETE cascade).
 */

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_home_products_items_kind" AS ENUM('launchpad', 'domains', 'email', 'workspace');
  ALTER TYPE "public"."enum_site_settings_hosting_menu_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_premium_email_why_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_premium_email_tools_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_premium_email_enterprise_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_cloud_hosting_infrastructure_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_cloud_hosting_github_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_cloud_hosting_languages_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_launchpad_ways_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_launchpad_how_steps_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_launchpad_infrastructure_points_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_launchpad_features_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_resources_links_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_about_principles_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_contact_channels_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_contact_office_icon" ADD VALUE 'mic';
  CREATE TABLE "home_products_items_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "home_products_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kind" "enum_home_products_items_kind",
  	"name" varchar,
  	"title" varchar,
  	"text" varchar,
  	"price" varchar,
  	"image_src_id" integer,
  	"image_alt" varchar,
  	"link_label" varchar,
  	"link_href" varchar
  );
  
  CREATE TABLE "home_assistant_points" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "home_pricing_others" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar
  );
  
  
  ALTER TABLE "home" ADD COLUMN "hero_image_src_id" integer;
  ALTER TABLE "home" ADD COLUMN "hero_image_alt" varchar;
  ALTER TABLE "home" ADD COLUMN "templates_eyebrow" varchar;
  ALTER TABLE "home" ADD COLUMN "templates_title" varchar;
  ALTER TABLE "home" ADD COLUMN "templates_lead" varchar;
  ALTER TABLE "home" ADD COLUMN "templates_guide_label" varchar;
  ALTER TABLE "home" ADD COLUMN "templates_link_label" varchar;
  ALTER TABLE "home" ADD COLUMN "templates_link_href" varchar;
  ALTER TABLE "home" ADD COLUMN "assistant_eyebrow" varchar;
  ALTER TABLE "home" ADD COLUMN "assistant_title" varchar;
  ALTER TABLE "home" ADD COLUMN "assistant_text" varchar;
  ALTER TABLE "home" ADD COLUMN "assistant_image_src_id" integer;
  ALTER TABLE "home" ADD COLUMN "assistant_image_alt" varchar;
  ALTER TABLE "home" ADD COLUMN "assistant_link_label" varchar;
  ALTER TABLE "home" ADD COLUMN "assistant_link_href" varchar;
  ALTER TABLE "home" ADD COLUMN "latest_eyebrow" varchar;
  ALTER TABLE "home" ADD COLUMN "latest_title" varchar;
  ALTER TABLE "home" ADD COLUMN "latest_lead" varchar;
  ALTER TABLE "home" ADD COLUMN "latest_count" numeric;
  ALTER TABLE "home" ADD COLUMN "latest_min_read" varchar;
  ALTER TABLE "home" ADD COLUMN "latest_link_label" varchar;
  ALTER TABLE "home" ADD COLUMN "latest_link_href" varchar;
  ALTER TABLE "home" ADD COLUMN "pricing_link_label" varchar;
  ALTER TABLE "home" ADD COLUMN "pricing_link_href" varchar;
  ALTER TABLE "home_products_items_features" ADD CONSTRAINT "home_products_items_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_products_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_products_items" ADD CONSTRAINT "home_products_items_image_src_id_media_id_fk" FOREIGN KEY ("image_src_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "home_products_items" ADD CONSTRAINT "home_products_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_assistant_points" ADD CONSTRAINT "home_assistant_points_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_pricing_others" ADD CONSTRAINT "home_pricing_others_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "home_products_items_features_order_idx" ON "home_products_items_features" USING btree ("_order");
  CREATE INDEX "home_products_items_features_parent_id_idx" ON "home_products_items_features" USING btree ("_parent_id");
  CREATE INDEX "home_products_items_order_idx" ON "home_products_items" USING btree ("_order");
  CREATE INDEX "home_products_items_parent_id_idx" ON "home_products_items" USING btree ("_parent_id");
  CREATE INDEX "home_products_items_image_image_src_idx" ON "home_products_items" USING btree ("image_src_id");
  CREATE INDEX "home_assistant_points_order_idx" ON "home_assistant_points" USING btree ("_order");
  CREATE INDEX "home_assistant_points_parent_id_idx" ON "home_assistant_points" USING btree ("_parent_id");
  CREATE INDEX "home_pricing_others_order_idx" ON "home_pricing_others" USING btree ("_order");
  CREATE INDEX "home_pricing_others_parent_id_idx" ON "home_pricing_others" USING btree ("_parent_id");
  ALTER TABLE "home" ADD CONSTRAINT "home_hero_image_src_id_media_id_fk" FOREIGN KEY ("hero_image_src_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "home" ADD CONSTRAINT "home_assistant_image_src_id_media_id_fk" FOREIGN KEY ("assistant_image_src_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "home_hero_image_hero_image_src_idx" ON "home" USING btree ("hero_image_src_id");
  CREATE INDEX "home_assistant_image_assistant_image_src_idx" ON "home" USING btree ("assistant_image_src_id");
  SELECT 1;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "home_products_items_features" CASCADE;
  DROP TABLE "home_products_items" CASCADE;
  DROP TABLE "home_assistant_points" CASCADE;
  DROP TABLE "home_pricing_others" CASCADE;
  ALTER TABLE "home" DROP CONSTRAINT "home_hero_image_src_id_media_id_fk";
  ALTER TABLE "home" DROP CONSTRAINT "home_assistant_image_src_id_media_id_fk";
  DROP INDEX "home_hero_image_hero_image_src_idx";
  DROP INDEX "home_assistant_image_assistant_image_src_idx";
  ALTER TABLE "home" DROP COLUMN "hero_image_src_id";
  ALTER TABLE "home" DROP COLUMN "hero_image_alt";
  ALTER TABLE "home" DROP COLUMN "templates_eyebrow";
  ALTER TABLE "home" DROP COLUMN "templates_title";
  ALTER TABLE "home" DROP COLUMN "templates_lead";
  ALTER TABLE "home" DROP COLUMN "templates_guide_label";
  ALTER TABLE "home" DROP COLUMN "templates_link_label";
  ALTER TABLE "home" DROP COLUMN "templates_link_href";
  ALTER TABLE "home" DROP COLUMN "assistant_eyebrow";
  ALTER TABLE "home" DROP COLUMN "assistant_title";
  ALTER TABLE "home" DROP COLUMN "assistant_text";
  ALTER TABLE "home" DROP COLUMN "assistant_image_src_id";
  ALTER TABLE "home" DROP COLUMN "assistant_image_alt";
  ALTER TABLE "home" DROP COLUMN "assistant_link_label";
  ALTER TABLE "home" DROP COLUMN "assistant_link_href";
  ALTER TABLE "home" DROP COLUMN "latest_eyebrow";
  ALTER TABLE "home" DROP COLUMN "latest_title";
  ALTER TABLE "home" DROP COLUMN "latest_lead";
  ALTER TABLE "home" DROP COLUMN "latest_count";
  ALTER TABLE "home" DROP COLUMN "latest_min_read";
  ALTER TABLE "home" DROP COLUMN "latest_link_label";
  ALTER TABLE "home" DROP COLUMN "latest_link_href";
  ALTER TABLE "home" DROP COLUMN "pricing_link_label";
  ALTER TABLE "home" DROP COLUMN "pricing_link_href";
  DROP TYPE "public"."enum_home_products_items_kind";`)
  // The "mic" icon values stay: Postgres can't remove a value from an enum, and keeping it does no harm.
}
