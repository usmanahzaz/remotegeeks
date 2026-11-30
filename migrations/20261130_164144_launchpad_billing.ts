import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_launchpad_apps_suspended_by" AS ENUM('staff', 'billing');
  ALTER TYPE "public"."enum_services_product" ADD VALUE 'launchpad';
  ALTER TABLE "services" ADD COLUMN "launchpad_billing_grace_ends_at" timestamp(3) with time zone;
  ALTER TABLE "services" ADD COLUMN "launchpad_billing_suspended_at" timestamp(3) with time zone;
  ALTER TABLE "services" ADD COLUMN "launchpad_billing_delete_after" timestamp(3) with time zone;
  ALTER TABLE "services" ADD COLUMN "launchpad_billing_pending_plan_id" integer;
  ALTER TABLE "services" ADD COLUMN "launchpad_billing_notices" jsonb;
  ALTER TABLE "services" ADD COLUMN "launchpad_billing_metering" jsonb;
  ALTER TABLE "plans" ADD COLUMN "launchpad_max_apps" numeric DEFAULT 1;
  ALTER TABLE "plans" ADD COLUMN "launchpad_cpus" numeric DEFAULT 0.5;
  ALTER TABLE "plans" ADD COLUMN "launchpad_memory_mb" numeric DEFAULT 512;
  ALTER TABLE "plans" ADD COLUMN "launchpad_bandwidth_gb" numeric DEFAULT 5;
  ALTER TABLE "plans" ADD COLUMN "launchpad_build_minutes" numeric DEFAULT 300;
  ALTER TABLE "plans" ADD COLUMN "launchpad_ai_requests_per_month" numeric DEFAULT 50;
  ALTER TABLE "plans" ADD COLUMN "launchpad_max_databases" numeric DEFAULT 0;
  ALTER TABLE "plans" ADD COLUMN "launchpad_custom_domains" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "launchpad_preview_deploys" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "launchpad_sleep_when_idle" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "launchpad_allow_overage" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "launchpad_overage_bandwidth_per_gb" numeric;
  ALTER TABLE "plans" ADD COLUMN "launchpad_overage_build_minute" numeric;
  ALTER TABLE "plans" ADD COLUMN "launchpad_overage_ai_request" numeric;
  ALTER TABLE "plans" ADD COLUMN "launchpad_stripe_overage_prices" jsonb;
  ALTER TABLE "launchpad_apps" ADD COLUMN "suspended_by" "enum_launchpad_apps_suspended_by";
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_enabled" boolean DEFAULT true;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_max_apps" numeric DEFAULT 1;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_cpus" numeric DEFAULT 0.5;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_memory_mb" numeric DEFAULT 512;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_max_databases" numeric DEFAULT 1;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_bandwidth_gb" numeric DEFAULT 5;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_build_minutes" numeric DEFAULT 100;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_ai_requests_per_month" numeric DEFAULT 20;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_custom_domains" boolean DEFAULT false;
  ALTER TABLE "launchpad_settings" ADD COLUMN "grace_days" numeric DEFAULT 7;
  ALTER TABLE "launchpad_settings" ADD COLUMN "retention_days" numeric DEFAULT 30;
  ALTER TABLE "launchpad_settings" ADD COLUMN "stripe_meters" jsonb;
  ALTER TABLE "services" ADD CONSTRAINT "services_launchpad_billing_pending_plan_id_plans_id_fk" FOREIGN KEY ("launchpad_billing_pending_plan_id") REFERENCES "public"."plans"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "services_launchpad_billing_launchpad_billing_pending_pla_idx" ON "services" USING btree ("launchpad_billing_pending_plan_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" DROP CONSTRAINT "services_launchpad_billing_pending_plan_id_plans_id_fk";
  
  ALTER TABLE "services" ALTER COLUMN "product" SET DATA TYPE text;
  DROP TYPE "public"."enum_services_product";
  CREATE TYPE "public"."enum_services_product" AS ENUM('domain', 'email', 'workspace', 'web', 'cloud');
  ALTER TABLE "services" ALTER COLUMN "product" SET DATA TYPE "public"."enum_services_product" USING "product"::"public"."enum_services_product";
  DROP INDEX "services_launchpad_billing_launchpad_billing_pending_pla_idx";
  ALTER TABLE "services" DROP COLUMN "launchpad_billing_grace_ends_at";
  ALTER TABLE "services" DROP COLUMN "launchpad_billing_suspended_at";
  ALTER TABLE "services" DROP COLUMN "launchpad_billing_delete_after";
  ALTER TABLE "services" DROP COLUMN "launchpad_billing_pending_plan_id";
  ALTER TABLE "services" DROP COLUMN "launchpad_billing_notices";
  ALTER TABLE "services" DROP COLUMN "launchpad_billing_metering";
  ALTER TABLE "plans" DROP COLUMN "launchpad_max_apps";
  ALTER TABLE "plans" DROP COLUMN "launchpad_cpus";
  ALTER TABLE "plans" DROP COLUMN "launchpad_memory_mb";
  ALTER TABLE "plans" DROP COLUMN "launchpad_bandwidth_gb";
  ALTER TABLE "plans" DROP COLUMN "launchpad_build_minutes";
  ALTER TABLE "plans" DROP COLUMN "launchpad_ai_requests_per_month";
  ALTER TABLE "plans" DROP COLUMN "launchpad_max_databases";
  ALTER TABLE "plans" DROP COLUMN "launchpad_custom_domains";
  ALTER TABLE "plans" DROP COLUMN "launchpad_preview_deploys";
  ALTER TABLE "plans" DROP COLUMN "launchpad_sleep_when_idle";
  ALTER TABLE "plans" DROP COLUMN "launchpad_allow_overage";
  ALTER TABLE "plans" DROP COLUMN "launchpad_overage_bandwidth_per_gb";
  ALTER TABLE "plans" DROP COLUMN "launchpad_overage_build_minute";
  ALTER TABLE "plans" DROP COLUMN "launchpad_overage_ai_request";
  ALTER TABLE "plans" DROP COLUMN "launchpad_stripe_overage_prices";
  ALTER TABLE "launchpad_apps" DROP COLUMN "suspended_by";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_enabled";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_max_apps";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_cpus";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_memory_mb";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_max_databases";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_bandwidth_gb";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_build_minutes";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_ai_requests_per_month";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_custom_domains";
  ALTER TABLE "launchpad_settings" DROP COLUMN "grace_days";
  ALTER TABLE "launchpad_settings" DROP COLUMN "retention_days";
  ALTER TABLE "launchpad_settings" DROP COLUMN "stripe_meters";
  DROP TYPE "public"."enum_launchpad_apps_suspended_by";`)
}
