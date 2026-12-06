import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_customers_two_factor_method" AS ENUM('off', 'app', 'email');
  ALTER TABLE "customers" ADD COLUMN "two_factor_method" "enum_customers_two_factor_method" DEFAULT 'off';
  ALTER TABLE "customers" ADD COLUMN "two_factor" jsonb;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "customers" DROP COLUMN "two_factor_method";
  ALTER TABLE "customers" DROP COLUMN "two_factor";
  DROP TYPE "public"."enum_customers_two_factor_method";`)
}
