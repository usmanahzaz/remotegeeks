import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_services_email_setup_stage" AS ENUM('provisioned', 'dns_needed', 'dns_saved', 'ready');
  CREATE TYPE "public"."enum_services_email_setup_dns_hosting" AS ENUM('remotegeeks', 'cloudflare', 'external', 'unknown');
  ALTER TABLE "services" ADD COLUMN "email_setup_stage" "enum_services_email_setup_stage";
  ALTER TABLE "services" ADD COLUMN "email_setup_dns_hosting" "enum_services_email_setup_dns_hosting";
  ALTER TABLE "services" ADD COLUMN "email_setup_dns_provider" varchar;
  ALTER TABLE "services" ADD COLUMN "email_setup_nameservers" jsonb;
  ALTER TABLE "services" ADD COLUMN "email_setup_last_check" jsonb;
  ALTER TABLE "services" ADD COLUMN "email_setup_checked_at" timestamp(3) with time zone;
  ALTER TABLE "services" ADD COLUMN "email_setup_auto_configured_at" timestamp(3) with time zone;
  ALTER TABLE "services" ADD COLUMN "email_setup_ready_at" timestamp(3) with time zone;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" DROP COLUMN "email_setup_stage";
  ALTER TABLE "services" DROP COLUMN "email_setup_dns_hosting";
  ALTER TABLE "services" DROP COLUMN "email_setup_dns_provider";
  ALTER TABLE "services" DROP COLUMN "email_setup_nameservers";
  ALTER TABLE "services" DROP COLUMN "email_setup_last_check";
  ALTER TABLE "services" DROP COLUMN "email_setup_checked_at";
  ALTER TABLE "services" DROP COLUMN "email_setup_auto_configured_at";
  ALTER TABLE "services" DROP COLUMN "email_setup_ready_at";
  DROP TYPE "public"."enum_services_email_setup_stage";
  DROP TYPE "public"."enum_services_email_setup_dns_hosting";`)
}
