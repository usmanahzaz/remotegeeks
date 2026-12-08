import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_build_settings_pause" AS ENUM('none', 'basic', 'all');
  CREATE TABLE "build_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"pause" "enum_build_settings_pause" DEFAULT 'none' NOT NULL,
  	"daily_budget_usd" numeric DEFAULT 50 NOT NULL,
  	"no_plan_cap_usd" numeric DEFAULT 3 NOT NULL,
  	"alert_day" varchar,
  	"alert_level" numeric,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  `)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "build_settings" CASCADE;
  DROP TYPE "public"."enum_build_settings_pause";`)
}
