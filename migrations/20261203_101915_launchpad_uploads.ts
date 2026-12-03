import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_launchpad_bundles_via" AS ENUM('upload', 'ai');
  ALTER TYPE "public"."enum_launchpad_apps_source_kind" ADD VALUE 'upload';
  CREATE TABLE "launchpad_bundles" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"app_id" integer,
  	"version" numeric DEFAULT 1 NOT NULL,
  	"label" varchar,
  	"file_count" numeric,
  	"size_bytes" numeric,
  	"via" "enum_launchpad_bundles_via" DEFAULT 'upload',
  	"sha256" varchar,
  	"file" varchar NOT NULL,
  	"created_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "launchpad_apps" ADD COLUMN "source_bundle_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_bundles_id" integer;
  ALTER TABLE "launchpad_bundles" ADD CONSTRAINT "launchpad_bundles_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_bundles" ADD CONSTRAINT "launchpad_bundles_app_id_launchpad_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_bundles" ADD CONSTRAINT "launchpad_bundles_created_by_id_customers_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "launchpad_bundles_organisation_idx" ON "launchpad_bundles" USING btree ("organisation_id");
  CREATE INDEX "launchpad_bundles_app_idx" ON "launchpad_bundles" USING btree ("app_id");
  CREATE INDEX "launchpad_bundles_created_by_idx" ON "launchpad_bundles" USING btree ("created_by_id");
  CREATE INDEX "launchpad_bundles_updated_at_idx" ON "launchpad_bundles" USING btree ("updated_at");
  CREATE INDEX "launchpad_bundles_created_at_idx" ON "launchpad_bundles" USING btree ("created_at");
  ALTER TABLE "launchpad_apps" ADD CONSTRAINT "launchpad_apps_source_bundle_id_launchpad_bundles_id_fk" FOREIGN KEY ("source_bundle_id") REFERENCES "public"."launchpad_bundles"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_bundles_fk" FOREIGN KEY ("launchpad_bundles_id") REFERENCES "public"."launchpad_bundles"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "launchpad_apps_source_source_bundle_idx" ON "launchpad_apps" USING btree ("source_bundle_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_bundles_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_bundles_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "launchpad_bundles" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "launchpad_bundles" CASCADE;
  ALTER TABLE "launchpad_apps" DROP CONSTRAINT "launchpad_apps_source_bundle_id_launchpad_bundles_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_bundles_fk";
  
  ALTER TABLE "launchpad_apps" ALTER COLUMN "source_kind" SET DATA TYPE text;
  ALTER TABLE "launchpad_apps" ALTER COLUMN "source_kind" SET DEFAULT 'github'::text;
  DROP TYPE "public"."enum_launchpad_apps_source_kind";
  CREATE TYPE "public"."enum_launchpad_apps_source_kind" AS ENUM('github', 'image');
  ALTER TABLE "launchpad_apps" ALTER COLUMN "source_kind" SET DEFAULT 'github'::"public"."enum_launchpad_apps_source_kind";
  ALTER TABLE "launchpad_apps" ALTER COLUMN "source_kind" SET DATA TYPE "public"."enum_launchpad_apps_source_kind" USING "source_kind"::"public"."enum_launchpad_apps_source_kind";
  DROP INDEX "launchpad_apps_source_source_bundle_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_bundles_id_idx";
  ALTER TABLE "launchpad_apps" DROP COLUMN "source_bundle_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_bundles_id";
  DROP TYPE "public"."enum_launchpad_bundles_via";`)
}
