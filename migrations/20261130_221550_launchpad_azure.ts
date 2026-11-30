import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_launchpad_settings_infra_providers" ADD VALUE 'azure';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "launchpad_settings_infra_providers" ALTER COLUMN "value" SET DATA TYPE text;
  DROP TYPE "public"."enum_launchpad_settings_infra_providers";
  CREATE TYPE "public"."enum_launchpad_settings_infra_providers" AS ENUM('google_cloud', 'aws');
  ALTER TABLE "launchpad_settings_infra_providers" ALTER COLUMN "value" SET DATA TYPE "public"."enum_launchpad_settings_infra_providers" USING "value"::"public"."enum_launchpad_settings_infra_providers";`)
}
