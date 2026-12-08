import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_services_product" ADD VALUE 'build';
  ALTER TYPE "public"."enum_plans_product" ADD VALUE 'build';
  ALTER TABLE "plans" ADD COLUMN "build_messages" numeric DEFAULT 10;
  ALTER TABLE "plans" ADD COLUMN "build_live_sites" numeric DEFAULT 1;
  ALTER TABLE "plans" ADD COLUMN "build_mobile_apps" numeric DEFAULT 0;
  ALTER TABLE "plans" ADD COLUMN "build_engineer_hours" numeric DEFAULT 0;
  ALTER TABLE "plans" ADD COLUMN "build_code" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "build_database" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "build_custom_domain" boolean DEFAULT false;
  ALTER TABLE "plans" ADD COLUMN "build_badge" boolean DEFAULT true;
  ALTER TABLE "plans" ADD COLUMN "build_cost_cap_usd" numeric;
  ALTER TABLE "build_credits" ADD COLUMN "ref" varchar;
  CREATE UNIQUE INDEX "build_credits_ref_idx" ON "build_credits" USING btree ("ref");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" ALTER COLUMN "product" SET DATA TYPE text;
  DROP TYPE "public"."enum_services_product";
  CREATE TYPE "public"."enum_services_product" AS ENUM('domain', 'email', 'workspace', 'web', 'cloud', 'launchpad');
  ALTER TABLE "services" ALTER COLUMN "product" SET DATA TYPE "public"."enum_services_product" USING "product"::"public"."enum_services_product";
  ALTER TABLE "plans" ALTER COLUMN "product" SET DATA TYPE text;
  DROP TYPE "public"."enum_plans_product";
  CREATE TYPE "public"."enum_plans_product" AS ENUM('web', 'cloud', 'launchpad');
  ALTER TABLE "plans" ALTER COLUMN "product" SET DATA TYPE "public"."enum_plans_product" USING "product"::"public"."enum_plans_product";
  DROP INDEX "build_credits_ref_idx";
  ALTER TABLE "plans" DROP COLUMN "build_messages";
  ALTER TABLE "plans" DROP COLUMN "build_live_sites";
  ALTER TABLE "plans" DROP COLUMN "build_mobile_apps";
  ALTER TABLE "plans" DROP COLUMN "build_engineer_hours";
  ALTER TABLE "plans" DROP COLUMN "build_code";
  ALTER TABLE "plans" DROP COLUMN "build_database";
  ALTER TABLE "plans" DROP COLUMN "build_custom_domain";
  ALTER TABLE "plans" DROP COLUMN "build_badge";
  ALTER TABLE "plans" DROP COLUMN "build_cost_cap_usd";
  ALTER TABLE "build_credits" DROP COLUMN "ref";`)
}
