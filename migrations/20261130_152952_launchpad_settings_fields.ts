import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_launchpad_settings_portal_access" AS ENUM('auto', 'everyone', 'hidden');
  ALTER TABLE "launchpad_apps" ADD COLUMN "settings_changed_at" timestamp(3) with time zone;
  ALTER TABLE "launchpad_settings" ADD COLUMN "portal_access" "enum_launchpad_settings_portal_access" DEFAULT 'auto';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "launchpad_apps" DROP COLUMN "settings_changed_at";
  ALTER TABLE "launchpad_settings" DROP COLUMN "portal_access";
  DROP TYPE "public"."enum_launchpad_settings_portal_access";`)
}
