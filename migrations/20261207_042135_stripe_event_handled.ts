import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "stripe_events" ADD COLUMN "handled_at" timestamp(3) with time zone;
   UPDATE "stripe_events" SET "handled_at" = "created_at" WHERE "handled_at" IS NULL;`) // every event recorded so far was handled
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "stripe_events" DROP COLUMN "handled_at";`)
}
