import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_services_product" ADD VALUE 'domain' BEFORE 'web';
  ALTER TYPE "public"."enum_services_product" ADD VALUE 'email' BEFORE 'web';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" ALTER COLUMN "product" SET DATA TYPE text;
  DROP TYPE "public"."enum_services_product";
  CREATE TYPE "public"."enum_services_product" AS ENUM('web', 'cloud');
  ALTER TABLE "services" ALTER COLUMN "product" SET DATA TYPE "public"."enum_services_product" USING "product"::"public"."enum_services_product";`)
}
