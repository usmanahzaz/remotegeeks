import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_launchpad_apps_source_kind" ADD VALUE 'template';
  ALTER TABLE "launchpad_apps" ADD COLUMN "source_template" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "launchpad_apps" ALTER COLUMN "source_kind" SET DATA TYPE text;
  ALTER TABLE "launchpad_apps" ALTER COLUMN "source_kind" SET DEFAULT 'github'::text;
  DROP TYPE "public"."enum_launchpad_apps_source_kind";
  CREATE TYPE "public"."enum_launchpad_apps_source_kind" AS ENUM('github', 'image', 'upload');
  ALTER TABLE "launchpad_apps" ALTER COLUMN "source_kind" SET DEFAULT 'github'::"public"."enum_launchpad_apps_source_kind";
  ALTER TABLE "launchpad_apps" ALTER COLUMN "source_kind" SET DATA TYPE "public"."enum_launchpad_apps_source_kind" USING "source_kind"::"public"."enum_launchpad_apps_source_kind";
  ALTER TABLE "launchpad_apps" DROP COLUMN "source_template";`)
}
