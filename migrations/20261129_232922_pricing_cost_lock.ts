import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "tlds" ADD COLUMN "cost_locked" boolean;
  ALTER TABLE "tlds" ADD COLUMN "last_manual_edit_at" timestamp(3) with time zone;
  ALTER TABLE "email_plans" ADD COLUMN "cost_locked" boolean;
  ALTER TABLE "email_plans" ADD COLUMN "last_manual_edit_at" timestamp(3) with time zone;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "tlds" DROP COLUMN "cost_locked";
  ALTER TABLE "tlds" DROP COLUMN "last_manual_edit_at";
  ALTER TABLE "email_plans" DROP COLUMN "cost_locked";
  ALTER TABLE "email_plans" DROP COLUMN "last_manual_edit_at";`)
}
