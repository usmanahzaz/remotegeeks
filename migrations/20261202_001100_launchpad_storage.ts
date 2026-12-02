import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "launchpad_storage" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"quota_gb" numeric,
  	"used_bytes" numeric,
  	"reported_at" timestamp(3) with time zone,
  	"volumes" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "plans" ADD COLUMN "launchpad_storage_gb" numeric DEFAULT 1;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_storage_id" integer;
  ALTER TABLE "launchpad_settings" ADD COLUMN "trial_storage_gb" numeric DEFAULT 1;
  ALTER TABLE "launchpad_storage" ADD CONSTRAINT "launchpad_storage_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "launchpad_storage_organisation_idx" ON "launchpad_storage" USING btree ("organisation_id");
  CREATE INDEX "launchpad_storage_updated_at_idx" ON "launchpad_storage" USING btree ("updated_at");
  CREATE INDEX "launchpad_storage_created_at_idx" ON "launchpad_storage" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_storage_fk" FOREIGN KEY ("launchpad_storage_id") REFERENCES "public"."launchpad_storage"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_launchpad_storage_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_storage_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "launchpad_storage" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "launchpad_storage" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_storage_fk";
  
  DROP INDEX "payload_locked_documents_rels_launchpad_storage_id_idx";
  ALTER TABLE "plans" DROP COLUMN "launchpad_storage_gb";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_storage_id";
  ALTER TABLE "launchpad_settings" DROP COLUMN "trial_storage_gb";`)
}
