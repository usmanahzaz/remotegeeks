import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_order_items_kind" ADD VALUE 'email_renew';
  ALTER TABLE "domains" ADD COLUMN "reminders_sent" jsonb;
  ALTER TABLE "orders" ADD COLUMN "stripe_invoice_id" varchar;
  ALTER TABLE "orders" ADD COLUMN "charge_attempts" numeric;
  ALTER TABLE "orders" ADD COLUMN "last_charge_at" timestamp(3) with time zone;
  ALTER TABLE "order_items" ADD COLUMN "refund_requested" boolean;
  ALTER TABLE "order_items" ADD COLUMN "refund_amount" numeric;
  ALTER TABLE "order_items" ADD COLUMN "refund_reason" varchar;
  ALTER TABLE "order_items" ADD COLUMN "refund_refunded_amount" numeric;
  ALTER TABLE "order_items" ADD COLUMN "refund_refunded_at" timestamp(3) with time zone;
  ALTER TABLE "order_items" ADD COLUMN "refund_stripe_refund_id" varchar;
  ALTER TABLE "supplier_settings" ADD COLUMN "last_billing_run_at" timestamp(3) with time zone;
  CREATE UNIQUE INDEX "orders_stripe_invoice_id_idx" ON "orders" USING btree ("stripe_invoice_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "order_items" ALTER COLUMN "kind" SET DATA TYPE text;
  DROP TYPE "public"."enum_order_items_kind";
  CREATE TYPE "public"."enum_order_items_kind" AS ENUM('domain_register', 'domain_transfer', 'domain_renew', 'email_new');
  ALTER TABLE "order_items" ALTER COLUMN "kind" SET DATA TYPE "public"."enum_order_items_kind" USING "kind"::"public"."enum_order_items_kind";
  DROP INDEX "orders_stripe_invoice_id_idx";
  ALTER TABLE "domains" DROP COLUMN "reminders_sent";
  ALTER TABLE "orders" DROP COLUMN "stripe_invoice_id";
  ALTER TABLE "orders" DROP COLUMN "charge_attempts";
  ALTER TABLE "orders" DROP COLUMN "last_charge_at";
  ALTER TABLE "order_items" DROP COLUMN "refund_requested";
  ALTER TABLE "order_items" DROP COLUMN "refund_amount";
  ALTER TABLE "order_items" DROP COLUMN "refund_reason";
  ALTER TABLE "order_items" DROP COLUMN "refund_refunded_amount";
  ALTER TABLE "order_items" DROP COLUMN "refund_refunded_at";
  ALTER TABLE "order_items" DROP COLUMN "refund_stripe_refund_id";
  ALTER TABLE "supplier_settings" DROP COLUMN "last_billing_run_at";`)
}
