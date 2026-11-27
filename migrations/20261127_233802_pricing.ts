import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_tlds_price_mode" AS ENUM('auto', 'manual');
  CREATE TYPE "public"."enum_tlds_cost_source" AS ENUM('manual', 'resellerclub');
  CREATE TYPE "public"."enum_email_plans_price_mode" AS ENUM('auto', 'manual');
  CREATE TYPE "public"."enum_price_history_catalogue" AS ENUM('tlds', 'email-plans');
  CREATE TYPE "public"."enum_price_history_source" AS ENUM('staff', 'rule', 'supplier', 'system');
  CREATE TYPE "public"."enum_pricing_settings_currency" AS ENUM('USD');
  CREATE TYPE "public"."enum_pricing_settings_rounding" AS ENUM('cents99', 'whole', 'none');
  CREATE TABLE "tlds" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"extension" varchar NOT NULL,
  	"sort_order" numeric DEFAULT 100,
  	"enabled" boolean DEFAULT false,
  	"popular" boolean,
  	"price_mode" "enum_tlds_price_mode" DEFAULT 'auto',
  	"cost_register" numeric,
  	"cost_renew" numeric,
  	"cost_transfer" numeric,
  	"cost_restore" numeric,
  	"price_register" numeric,
  	"price_renew" numeric,
  	"price_transfer" numeric,
  	"price_restore" numeric,
  	"promo_price" numeric,
  	"promo_starts_at" timestamp(3) with time zone,
  	"promo_ends_at" timestamp(3) with time zone,
  	"min_years" numeric DEFAULT 1,
  	"max_years" numeric DEFAULT 10,
  	"cost_source" "enum_tlds_cost_source" DEFAULT 'manual',
  	"cost_synced_at" timestamp(3) with time zone,
  	"supplier_available" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "email_plans_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar NOT NULL
  );
  
  CREATE TABLE "email_plans" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"enabled" boolean DEFAULT false,
  	"featured" boolean,
  	"sort_order" numeric DEFAULT 100,
  	"blurb" varchar,
  	"storage_gb" numeric,
  	"min_mailboxes" numeric DEFAULT 1,
  	"price_mode" "enum_email_plans_price_mode" DEFAULT 'auto',
  	"cost_monthly" numeric,
  	"cost_yearly" numeric,
  	"price_monthly" numeric,
  	"price_yearly" numeric,
  	"provider_plan_id" varchar,
  	"cost_synced_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "price_history" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"item" varchar NOT NULL,
  	"catalogue" "enum_price_history_catalogue" NOT NULL,
  	"doc_id" varchar NOT NULL,
  	"field" varchar NOT NULL,
  	"old_value" numeric,
  	"new_value" numeric,
  	"source" "enum_price_history_source" NOT NULL,
  	"changed_by" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "pricing_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"currency" "enum_pricing_settings_currency" DEFAULT 'USD',
  	"markup_percent" numeric DEFAULT 30 NOT NULL,
  	"min_markup" numeric DEFAULT 2 NOT NULL,
  	"rounding" "enum_pricing_settings_rounding" DEFAULT 'cents99' NOT NULL,
  	"min_margin_percent" numeric DEFAULT 15 NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "tlds_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "email_plans_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "price_history_id" integer;
  ALTER TABLE "email_plans_features" ADD CONSTRAINT "email_plans_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."email_plans"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "tlds_extension_idx" ON "tlds" USING btree ("extension");
  CREATE INDEX "tlds_updated_at_idx" ON "tlds" USING btree ("updated_at");
  CREATE INDEX "tlds_created_at_idx" ON "tlds" USING btree ("created_at");
  CREATE INDEX "email_plans_features_order_idx" ON "email_plans_features" USING btree ("_order");
  CREATE INDEX "email_plans_features_parent_id_idx" ON "email_plans_features" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "email_plans_slug_idx" ON "email_plans" USING btree ("slug");
  CREATE INDEX "email_plans_updated_at_idx" ON "email_plans" USING btree ("updated_at");
  CREATE INDEX "email_plans_created_at_idx" ON "email_plans" USING btree ("created_at");
  CREATE INDEX "price_history_item_idx" ON "price_history" USING btree ("item");
  CREATE INDEX "price_history_doc_id_idx" ON "price_history" USING btree ("doc_id");
  CREATE INDEX "price_history_updated_at_idx" ON "price_history" USING btree ("updated_at");
  CREATE INDEX "price_history_created_at_idx" ON "price_history" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_tlds_fk" FOREIGN KEY ("tlds_id") REFERENCES "public"."tlds"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_email_plans_fk" FOREIGN KEY ("email_plans_id") REFERENCES "public"."email_plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_price_history_fk" FOREIGN KEY ("price_history_id") REFERENCES "public"."price_history"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_tlds_id_idx" ON "payload_locked_documents_rels" USING btree ("tlds_id");
  CREATE INDEX "payload_locked_documents_rels_email_plans_id_idx" ON "payload_locked_documents_rels" USING btree ("email_plans_id");
  CREATE INDEX "payload_locked_documents_rels_price_history_id_idx" ON "payload_locked_documents_rels" USING btree ("price_history_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "tlds" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "email_plans_features" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "email_plans" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "price_history" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pricing_settings" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "tlds" CASCADE;
  DROP TABLE "email_plans_features" CASCADE;
  DROP TABLE "email_plans" CASCADE;
  DROP TABLE "price_history" CASCADE;
  DROP TABLE "pricing_settings" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_tlds_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_email_plans_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_price_history_fk";
  
  DROP INDEX "payload_locked_documents_rels_tlds_id_idx";
  DROP INDEX "payload_locked_documents_rels_email_plans_id_idx";
  DROP INDEX "payload_locked_documents_rels_price_history_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "tlds_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "email_plans_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "price_history_id";
  DROP TYPE "public"."enum_tlds_price_mode";
  DROP TYPE "public"."enum_tlds_cost_source";
  DROP TYPE "public"."enum_email_plans_price_mode";
  DROP TYPE "public"."enum_price_history_catalogue";
  DROP TYPE "public"."enum_price_history_source";
  DROP TYPE "public"."enum_pricing_settings_currency";
  DROP TYPE "public"."enum_pricing_settings_rounding";`)
}
