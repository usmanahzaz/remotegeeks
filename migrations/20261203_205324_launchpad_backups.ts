import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_launchpad_backups_kind" AS ENUM('scheduled', 'before-restore', 'manual');
  CREATE TYPE "public"."enum_launchpad_backup_jobs_status" AS ENUM('queued', 'running', 'done', 'failed');
  CREATE TABLE "launchpad_backups" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"app_id" integer,
  	"snapshot_id" varchar NOT NULL,
  	"taken_at" timestamp(3) with time zone NOT NULL,
  	"kind" "enum_launchpad_backups_kind" DEFAULT 'scheduled',
  	"size_bytes" numeric,
  	"files" boolean,
  	"databases" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "launchpad_backup_jobs" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"app_id" integer,
  	"backup_id" integer,
  	"snapshot_id" varchar NOT NULL,
  	"taken_at" timestamp(3) with time zone,
  	"status" "enum_launchpad_backup_jobs_status" DEFAULT 'queued',
  	"started_at" timestamp(3) with time zone,
  	"finished_at" timestamp(3) with time zone,
  	"error" varchar,
  	"requested_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "plans" ADD COLUMN "launchpad_backup_days" numeric DEFAULT 7;
  ALTER TABLE "plans" ADD COLUMN "launchpad_backup_every_hours" numeric DEFAULT 24;
  ALTER TABLE "launchpad_storage" ADD COLUMN "backup_key_encrypted" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_backups_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_backup_jobs_id" integer;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_backup_days" numeric DEFAULT 7;
  ALTER TABLE "launchpad_settings" ADD COLUMN "backup_agent_seen_at" timestamp(3) with time zone;
  ALTER TABLE "launchpad_backups" ADD CONSTRAINT "launchpad_backups_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_backups" ADD CONSTRAINT "launchpad_backups_app_id_launchpad_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_backup_jobs" ADD CONSTRAINT "launchpad_backup_jobs_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_backup_jobs" ADD CONSTRAINT "launchpad_backup_jobs_app_id_launchpad_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_backup_jobs" ADD CONSTRAINT "launchpad_backup_jobs_backup_id_launchpad_backups_id_fk" FOREIGN KEY ("backup_id") REFERENCES "public"."launchpad_backups"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_backup_jobs" ADD CONSTRAINT "launchpad_backup_jobs_requested_by_id_customers_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "launchpad_backups_organisation_idx" ON "launchpad_backups" USING btree ("organisation_id");
  CREATE INDEX "launchpad_backups_app_idx" ON "launchpad_backups" USING btree ("app_id");
  CREATE INDEX "launchpad_backups_snapshot_id_idx" ON "launchpad_backups" USING btree ("snapshot_id");
  CREATE INDEX "launchpad_backups_taken_at_idx" ON "launchpad_backups" USING btree ("taken_at");
  CREATE INDEX "launchpad_backups_updated_at_idx" ON "launchpad_backups" USING btree ("updated_at");
  CREATE INDEX "launchpad_backups_created_at_idx" ON "launchpad_backups" USING btree ("created_at");
  CREATE INDEX "launchpad_backup_jobs_organisation_idx" ON "launchpad_backup_jobs" USING btree ("organisation_id");
  CREATE INDEX "launchpad_backup_jobs_app_idx" ON "launchpad_backup_jobs" USING btree ("app_id");
  CREATE INDEX "launchpad_backup_jobs_backup_idx" ON "launchpad_backup_jobs" USING btree ("backup_id");
  CREATE INDEX "launchpad_backup_jobs_status_idx" ON "launchpad_backup_jobs" USING btree ("status");
  CREATE INDEX "launchpad_backup_jobs_requested_by_idx" ON "launchpad_backup_jobs" USING btree ("requested_by_id");
  CREATE INDEX "launchpad_backup_jobs_updated_at_idx" ON "launchpad_backup_jobs" USING btree ("updated_at");
  CREATE INDEX "launchpad_backup_jobs_created_at_idx" ON "launchpad_backup_jobs" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_backups_fk" FOREIGN KEY ("launchpad_backups_id") REFERENCES "public"."launchpad_backups"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_backup_jobs_fk" FOREIGN KEY ("launchpad_backup_jobs_id") REFERENCES "public"."launchpad_backup_jobs"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_launchpad_backups_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_backups_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_backup_jobs_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_backup_jobs_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "launchpad_backups" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_backup_jobs" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "launchpad_backups" CASCADE;
  DROP TABLE "launchpad_backup_jobs" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_backups_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_backup_jobs_fk";
  
  DROP INDEX "payload_locked_documents_rels_launchpad_backups_id_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_backup_jobs_id_idx";
  ALTER TABLE "plans" DROP COLUMN "launchpad_backup_days";
  ALTER TABLE "plans" DROP COLUMN "launchpad_backup_every_hours";
  ALTER TABLE "launchpad_storage" DROP COLUMN "backup_key_encrypted";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_backups_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_backup_jobs_id";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_backup_days";
  ALTER TABLE "launchpad_settings" DROP COLUMN "backup_agent_seen_at";
  DROP TYPE "public"."enum_launchpad_backups_kind";
  DROP TYPE "public"."enum_launchpad_backup_jobs_status";`)
}
