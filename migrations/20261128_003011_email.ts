import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" ADD COLUMN "email_plan_id" integer;
  ALTER TABLE "services" ADD COLUMN "quantity" numeric;
  ALTER TABLE "services" ADD COLUMN "supplier_order_id" varchar;
  ALTER TABLE "services" ADD COLUMN "supplier_status" varchar;
  ALTER TABLE "orders" ADD COLUMN "stripe_subscription_id" varchar;
  ALTER TABLE "services" ADD CONSTRAINT "services_email_plan_id_email_plans_id_fk" FOREIGN KEY ("email_plan_id") REFERENCES "public"."email_plans"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "services_email_plan_idx" ON "services" USING btree ("email_plan_id");
  CREATE INDEX "services_supplier_order_id_idx" ON "services" USING btree ("supplier_order_id");
  CREATE INDEX "orders_stripe_subscription_id_idx" ON "orders" USING btree ("stripe_subscription_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" DROP CONSTRAINT "services_email_plan_id_email_plans_id_fk";
  
  DROP INDEX "services_email_plan_idx";
  DROP INDEX "services_supplier_order_id_idx";
  DROP INDEX "orders_stripe_subscription_id_idx";
  ALTER TABLE "services" DROP COLUMN "email_plan_id";
  ALTER TABLE "services" DROP COLUMN "quantity";
  ALTER TABLE "services" DROP COLUMN "supplier_order_id";
  ALTER TABLE "services" DROP COLUMN "supplier_status";
  ALTER TABLE "orders" DROP COLUMN "stripe_subscription_id";`)
}
