import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_domains_status" AS ENUM('pending', 'pending_transfer', 'active', 'expired', 'suspended', 'gone');
  CREATE TYPE "public"."enum_domains_dns_mode" AS ENUM('supplier', 'cloudflare', 'custom');
  CREATE TYPE "public"."enum_domains_supplier" AS ENUM('resellerclub', 'mock');
  CREATE TYPE "public"."enum_orders_status" AS ENUM('awaiting_payment', 'processing', 'completed', 'attention', 'cancelled', 'refunded');
  CREATE TYPE "public"."enum_order_items_kind" AS ENUM('domain_register', 'domain_transfer', 'domain_renew', 'email_new');
  CREATE TYPE "public"."enum_order_items_status" AS ENUM('awaiting_payment', 'paid', 'provisioning', 'waiting_funds', 'waiting_supplier', 'waiting_customer', 'completed', 'failed', 'cancelled', 'refunded');
  CREATE TYPE "public"."enum_supplier_settings_mode" AS ENUM('off', 'test', 'live', 'mock');
  CREATE TABLE "domains_nameservers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"host" varchar NOT NULL
  );
  
  CREATE TABLE "domains" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"status" "enum_domains_status" DEFAULT 'pending' NOT NULL,
  	"expires_at" timestamp(3) with time zone,
  	"auto_renew" boolean DEFAULT true,
  	"locked" boolean,
  	"privacy" boolean,
  	"dns_mode" "enum_domains_dns_mode" DEFAULT 'supplier',
  	"service_id" integer,
  	"supplier" "enum_domains_supplier" DEFAULT 'resellerclub',
  	"supplier_order_id" varchar,
  	"supplier_status" varchar,
  	"last_synced_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "orders" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"reference" varchar NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"customer_id" integer,
  	"status" "enum_orders_status" DEFAULT 'awaiting_payment' NOT NULL,
  	"total" numeric NOT NULL,
  	"currency" varchar DEFAULT 'USD',
  	"paid_at" timestamp(3) with time zone,
  	"completed_at" timestamp(3) with time zone,
  	"stripe_checkout_session_id" varchar,
  	"stripe_payment_intent_id" varchar,
  	"staff_notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "order_items" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order_id" integer NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"kind" "enum_order_items_kind" NOT NULL,
  	"label" varchar NOT NULL,
  	"years" numeric DEFAULT 1,
  	"quantity" numeric DEFAULT 1,
  	"amount" numeric NOT NULL,
  	"status" "enum_order_items_status" DEFAULT 'awaiting_payment' NOT NULL,
  	"attempts" numeric DEFAULT 0,
  	"next_attempt_at" timestamp(3) with time zone,
  	"last_error" varchar,
  	"status_note" varchar,
  	"details" jsonb,
  	"supplier_order_id" varchar,
  	"supplier_status" varchar,
  	"service_id" integer,
  	"domain_id" integer,
  	"locked_until" timestamp(3) with time zone,
  	"completed_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "supplier_transactions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"provider" varchar NOT NULL,
  	"action" varchar NOT NULL,
  	"ok" boolean,
  	"duration_ms" numeric,
  	"error" varchar,
  	"order_item_id" integer,
  	"request" jsonb,
  	"response" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "supplier_settings_default_nameservers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"host" varchar NOT NULL
  );
  
  CREATE TABLE "supplier_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"mode" "enum_supplier_settings_mode" DEFAULT 'off' NOT NULL,
  	"reseller_id" varchar,
  	"new_api_key" varchar,
  	"api_key_last4" varchar,
  	"api_key_encrypted" varchar,
  	"low_balance_alert" numeric DEFAULT 100,
  	"run_test" boolean DEFAULT false,
  	"run_sync" boolean DEFAULT false,
  	"last_test" varchar,
  	"balance" numeric,
  	"balance_checked_at" timestamp(3) with time zone,
  	"last_sync" varchar,
  	"sync_requested_at" timestamp(3) with time zone,
  	"last_sync_at" timestamp(3) with time zone,
  	"last_domain_sync_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "services" ALTER COLUMN "plan_id" DROP NOT NULL;
  ALTER TABLE "organisations" ADD COLUMN "supplier_customer_id" varchar;
  ALTER TABLE "organisations" ADD COLUMN "supplier_contact_id" varchar;
  ALTER TABLE "tlds" ADD COLUMN "supplier_product_key" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "domains_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "orders_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "order_items_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "supplier_transactions_id" integer;
  ALTER TABLE "pricing_settings" ADD COLUMN "email_markup_percent" numeric DEFAULT 50 NOT NULL;
  ALTER TABLE "pricing_settings" ADD COLUMN "email_min_markup" numeric DEFAULT 0.5 NOT NULL;
  ALTER TABLE "pricing_settings" ADD COLUMN "auto_enable_new" boolean DEFAULT true;
  ALTER TABLE "domains_nameservers" ADD CONSTRAINT "domains_nameservers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."domains"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "domains" ADD CONSTRAINT "domains_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "domains" ADD CONSTRAINT "domains_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_items" ADD CONSTRAINT "order_items_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_items" ADD CONSTRAINT "order_items_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_items" ADD CONSTRAINT "order_items_domain_id_domains_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."domains"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "supplier_transactions" ADD CONSTRAINT "supplier_transactions_order_item_id_order_items_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "supplier_settings_default_nameservers" ADD CONSTRAINT "supplier_settings_default_nameservers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."supplier_settings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "domains_nameservers_order_idx" ON "domains_nameservers" USING btree ("_order");
  CREATE INDEX "domains_nameservers_parent_id_idx" ON "domains_nameservers" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "domains_name_idx" ON "domains" USING btree ("name");
  CREATE INDEX "domains_organisation_idx" ON "domains" USING btree ("organisation_id");
  CREATE INDEX "domains_status_idx" ON "domains" USING btree ("status");
  CREATE INDEX "domains_expires_at_idx" ON "domains" USING btree ("expires_at");
  CREATE INDEX "domains_service_idx" ON "domains" USING btree ("service_id");
  CREATE INDEX "domains_supplier_order_id_idx" ON "domains" USING btree ("supplier_order_id");
  CREATE INDEX "domains_updated_at_idx" ON "domains" USING btree ("updated_at");
  CREATE INDEX "domains_created_at_idx" ON "domains" USING btree ("created_at");
  CREATE UNIQUE INDEX "orders_reference_idx" ON "orders" USING btree ("reference");
  CREATE INDEX "orders_organisation_idx" ON "orders" USING btree ("organisation_id");
  CREATE INDEX "orders_customer_idx" ON "orders" USING btree ("customer_id");
  CREATE INDEX "orders_status_idx" ON "orders" USING btree ("status");
  CREATE UNIQUE INDEX "orders_stripe_checkout_session_id_idx" ON "orders" USING btree ("stripe_checkout_session_id");
  CREATE INDEX "orders_stripe_payment_intent_id_idx" ON "orders" USING btree ("stripe_payment_intent_id");
  CREATE INDEX "orders_updated_at_idx" ON "orders" USING btree ("updated_at");
  CREATE INDEX "orders_created_at_idx" ON "orders" USING btree ("created_at");
  CREATE INDEX "order_items_order_idx" ON "order_items" USING btree ("order_id");
  CREATE INDEX "order_items_organisation_idx" ON "order_items" USING btree ("organisation_id");
  CREATE INDEX "order_items_status_idx" ON "order_items" USING btree ("status");
  CREATE INDEX "order_items_next_attempt_at_idx" ON "order_items" USING btree ("next_attempt_at");
  CREATE INDEX "order_items_supplier_order_id_idx" ON "order_items" USING btree ("supplier_order_id");
  CREATE INDEX "order_items_service_idx" ON "order_items" USING btree ("service_id");
  CREATE INDEX "order_items_domain_idx" ON "order_items" USING btree ("domain_id");
  CREATE INDEX "order_items_updated_at_idx" ON "order_items" USING btree ("updated_at");
  CREATE INDEX "order_items_created_at_idx" ON "order_items" USING btree ("created_at");
  CREATE INDEX "supplier_transactions_action_idx" ON "supplier_transactions" USING btree ("action");
  CREATE INDEX "supplier_transactions_order_item_idx" ON "supplier_transactions" USING btree ("order_item_id");
  CREATE INDEX "supplier_transactions_updated_at_idx" ON "supplier_transactions" USING btree ("updated_at");
  CREATE INDEX "supplier_transactions_created_at_idx" ON "supplier_transactions" USING btree ("created_at");
  CREATE INDEX "supplier_settings_default_nameservers_order_idx" ON "supplier_settings_default_nameservers" USING btree ("_order");
  CREATE INDEX "supplier_settings_default_nameservers_parent_id_idx" ON "supplier_settings_default_nameservers" USING btree ("_parent_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_domains_fk" FOREIGN KEY ("domains_id") REFERENCES "public"."domains"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_orders_fk" FOREIGN KEY ("orders_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_order_items_fk" FOREIGN KEY ("order_items_id") REFERENCES "public"."order_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_supplier_transactions_fk" FOREIGN KEY ("supplier_transactions_id") REFERENCES "public"."supplier_transactions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_domains_id_idx" ON "payload_locked_documents_rels" USING btree ("domains_id");
  CREATE INDEX "payload_locked_documents_rels_orders_id_idx" ON "payload_locked_documents_rels" USING btree ("orders_id");
  CREATE INDEX "payload_locked_documents_rels_order_items_id_idx" ON "payload_locked_documents_rels" USING btree ("order_items_id");
  CREATE INDEX "payload_locked_documents_rels_supplier_transactions_id_idx" ON "payload_locked_documents_rels" USING btree ("supplier_transactions_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "domains_nameservers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "domains" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "orders" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "order_items" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "supplier_transactions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "supplier_settings_default_nameservers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "supplier_settings" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "domains_nameservers" CASCADE;
  DROP TABLE "domains" CASCADE;
  DROP TABLE "orders" CASCADE;
  DROP TABLE "order_items" CASCADE;
  DROP TABLE "supplier_transactions" CASCADE;
  DROP TABLE "supplier_settings_default_nameservers" CASCADE;
  DROP TABLE "supplier_settings" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_domains_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_orders_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_order_items_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_supplier_transactions_fk";
  
  DROP INDEX "payload_locked_documents_rels_domains_id_idx";
  DROP INDEX "payload_locked_documents_rels_orders_id_idx";
  DROP INDEX "payload_locked_documents_rels_order_items_id_idx";
  DROP INDEX "payload_locked_documents_rels_supplier_transactions_id_idx";
  ALTER TABLE "services" ALTER COLUMN "plan_id" SET NOT NULL;
  ALTER TABLE "organisations" DROP COLUMN "supplier_customer_id";
  ALTER TABLE "organisations" DROP COLUMN "supplier_contact_id";
  ALTER TABLE "tlds" DROP COLUMN "supplier_product_key";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "domains_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "orders_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "order_items_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "supplier_transactions_id";
  ALTER TABLE "pricing_settings" DROP COLUMN "email_markup_percent";
  ALTER TABLE "pricing_settings" DROP COLUMN "email_min_markup";
  ALTER TABLE "pricing_settings" DROP COLUMN "auto_enable_new";
  DROP TYPE "public"."enum_domains_status";
  DROP TYPE "public"."enum_domains_dns_mode";
  DROP TYPE "public"."enum_domains_supplier";
  DROP TYPE "public"."enum_orders_status";
  DROP TYPE "public"."enum_order_items_kind";
  DROP TYPE "public"."enum_order_items_status";
  DROP TYPE "public"."enum_supplier_settings_mode";`)
}
