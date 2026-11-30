import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "email_plans" ADD COLUMN "intro_percent" numeric;
  ALTER TABLE "email_plans" ADD COLUMN "intro_months" numeric;
  ALTER TABLE "email_plans" ADD COLUMN "contact_sales" boolean;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "email_plans" DROP COLUMN "intro_percent";
  ALTER TABLE "email_plans" DROP COLUMN "intro_months";
  ALTER TABLE "email_plans" DROP COLUMN "contact_sales";`)
}
