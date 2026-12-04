import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_launchpad_ai_messages_thread" AS ENUM('app', 'account', 'plan');
  ALTER TABLE "launchpad_ai_messages" ADD COLUMN "thread" "enum_launchpad_ai_messages_thread";
  CREATE INDEX "launchpad_ai_messages_thread_idx" ON "launchpad_ai_messages" USING btree ("thread");
  UPDATE "launchpad_ai_messages" SET "thread" = CASE WHEN "app_id" IS NOT NULL THEN 'app'::"enum_launchpad_ai_messages_thread" ELSE 'plan'::"enum_launchpad_ai_messages_thread" END WHERE "thread" IS NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "launchpad_ai_messages_thread_idx";
  ALTER TABLE "launchpad_ai_messages" DROP COLUMN "thread";
  DROP TYPE "public"."enum_launchpad_ai_messages_thread";`)
}
