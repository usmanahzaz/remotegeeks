import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_email_plans_family" AS ENUM('titan', 'google');
  ALTER TYPE "public"."enum_services_product" ADD VALUE 'workspace' BEFORE 'web';
  ALTER TYPE "public"."enum_order_items_kind" ADD VALUE 'workspace_new';
  ALTER TYPE "public"."enum_order_items_kind" ADD VALUE 'workspace_renew';
  ALTER TYPE "public"."enum_email_plans_tier" ADD VALUE 'gw_starter';
  ALTER TYPE "public"."enum_email_plans_tier" ADD VALUE 'gw_standard';
  ALTER TYPE "public"."enum_email_plans_tier" ADD VALUE 'gw_plus';
  ALTER TYPE "public"."enum_email_plans_tier" ADD VALUE 'gw_enterprise';
  ALTER TABLE "order_items" ADD COLUMN "cost" numeric;
  ALTER TABLE "order_items" ADD COLUMN "payment_fee" numeric;
  ALTER TABLE "email_plans" ADD COLUMN "family" "enum_email_plans_family" DEFAULT 'titan' NOT NULL;
  CREATE INDEX "email_plans_family_idx" ON "email_plans" USING btree ("family");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" ALTER COLUMN "product" SET DATA TYPE text;
  DROP TYPE "public"."enum_services_product";
  CREATE TYPE "public"."enum_services_product" AS ENUM('domain', 'email', 'web', 'cloud');
  ALTER TABLE "services" ALTER COLUMN "product" SET DATA TYPE "public"."enum_services_product" USING "product"::"public"."enum_services_product";
  ALTER TABLE "order_items" ALTER COLUMN "kind" SET DATA TYPE text;
  DROP TYPE "public"."enum_order_items_kind";
  CREATE TYPE "public"."enum_order_items_kind" AS ENUM('domain_register', 'domain_transfer', 'domain_renew', 'email_new', 'email_renew');
  ALTER TABLE "order_items" ALTER COLUMN "kind" SET DATA TYPE "public"."enum_order_items_kind" USING "kind"::"public"."enum_order_items_kind";
  ALTER TABLE "email_plans" ALTER COLUMN "tier" SET DATA TYPE text;
  DROP TYPE "public"."enum_email_plans_tier";
  CREATE TYPE "public"."enum_email_plans_tier" AS ENUM('professional', 'business', 'enterprise');
  ALTER TABLE "email_plans" ALTER COLUMN "tier" SET DATA TYPE "public"."enum_email_plans_tier" USING "tier"::"public"."enum_email_plans_tier";
  DROP INDEX "email_plans_family_idx";
  ALTER TABLE "order_items" DROP COLUMN "cost";
  ALTER TABLE "order_items" DROP COLUMN "payment_fee";
  ALTER TABLE "email_plans" DROP COLUMN "family";
  DROP TYPE "public"."enum_email_plans_family";`)
}
