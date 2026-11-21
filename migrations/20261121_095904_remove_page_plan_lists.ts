import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "home_pricing_tabs_plans_features" CASCADE;
  DROP TABLE "home_pricing_tabs_plans" CASCADE;
  DROP TABLE "web_hosting_plans_items_features" CASCADE;
  DROP TABLE "web_hosting_plans_items" CASCADE;
  DROP TABLE "cloud_hosting_pricing_plans_features" CASCADE;
  DROP TABLE "cloud_hosting_pricing_plans" CASCADE;
  ALTER TABLE "web_hosting" ADD COLUMN "plans_note" varchar;
  ALTER TABLE "cloud_hosting" ADD COLUMN "pricing_unit" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "home_pricing_tabs_plans_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "home_pricing_tabs_plans" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"blurb" varchar,
  	"price" varchar,
  	"unit" varchar,
  	"cta" varchar,
  	"featured" boolean
  );
  
  CREATE TABLE "web_hosting_plans_items_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "web_hosting_plans_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"blurb" varchar,
  	"price" varchar,
  	"unit" varchar,
  	"cta" varchar,
  	"featured" boolean
  );
  
  CREATE TABLE "cloud_hosting_pricing_plans_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "cloud_hosting_pricing_plans" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"blurb" varchar,
  	"price" varchar,
  	"unit" varchar,
  	"cta" varchar,
  	"featured" boolean
  );
  
  ALTER TABLE "home_pricing_tabs_plans_features" ADD CONSTRAINT "home_pricing_tabs_plans_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_pricing_tabs_plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_pricing_tabs_plans" ADD CONSTRAINT "home_pricing_tabs_plans_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_pricing_tabs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_plans_items_features" ADD CONSTRAINT "web_hosting_plans_items_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting_plans_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_plans_items" ADD CONSTRAINT "web_hosting_plans_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_pricing_plans_features" ADD CONSTRAINT "cloud_hosting_pricing_plans_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting_pricing_plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_pricing_plans" ADD CONSTRAINT "cloud_hosting_pricing_plans_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "home_pricing_tabs_plans_features_order_idx" ON "home_pricing_tabs_plans_features" USING btree ("_order");
  CREATE INDEX "home_pricing_tabs_plans_features_parent_id_idx" ON "home_pricing_tabs_plans_features" USING btree ("_parent_id");
  CREATE INDEX "home_pricing_tabs_plans_order_idx" ON "home_pricing_tabs_plans" USING btree ("_order");
  CREATE INDEX "home_pricing_tabs_plans_parent_id_idx" ON "home_pricing_tabs_plans" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_plans_items_features_order_idx" ON "web_hosting_plans_items_features" USING btree ("_order");
  CREATE INDEX "web_hosting_plans_items_features_parent_id_idx" ON "web_hosting_plans_items_features" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_plans_items_order_idx" ON "web_hosting_plans_items" USING btree ("_order");
  CREATE INDEX "web_hosting_plans_items_parent_id_idx" ON "web_hosting_plans_items" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_pricing_plans_features_order_idx" ON "cloud_hosting_pricing_plans_features" USING btree ("_order");
  CREATE INDEX "cloud_hosting_pricing_plans_features_parent_id_idx" ON "cloud_hosting_pricing_plans_features" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_pricing_plans_order_idx" ON "cloud_hosting_pricing_plans" USING btree ("_order");
  CREATE INDEX "cloud_hosting_pricing_plans_parent_id_idx" ON "cloud_hosting_pricing_plans" USING btree ("_parent_id");
  ALTER TABLE "web_hosting" DROP COLUMN "plans_note";
  ALTER TABLE "cloud_hosting" DROP COLUMN "pricing_unit";`)
}
