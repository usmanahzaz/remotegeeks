import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_build_projects_stack" AS ENUM('site', 'app');
  CREATE TYPE "public"."enum_build_projects_status" AS ENUM('draft', 'building', 'ready', 'failed');
  CREATE TYPE "public"."enum_build_messages_role" AS ENUM('user', 'assistant');
  CREATE TYPE "public"."enum_build_messages_kind" AS ENUM('plan', 'build', 'change', 'chat');
  CREATE TYPE "public"."enum_build_messages_status" AS ENUM('ok', 'failed');
  CREATE TYPE "public"."enum_build_credits_kind" AS ENUM('grant', 'topup', 'spend', 'refund', 'adjust', 'expire');
  CREATE TABLE "build_projects" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"name" varchar NOT NULL,
  	"stack" "enum_build_projects_stack" DEFAULT 'site' NOT NULL,
  	"status" "enum_build_projects_status" DEFAULT 'draft' NOT NULL,
  	"idea" varchar NOT NULL,
  	"plan" jsonb,
  	"files" jsonb,
  	"version" numeric DEFAULT 0,
  	"app_id" integer,
  	"created_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "build_versions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"project_id" integer NOT NULL,
  	"number" numeric NOT NULL,
  	"summary" varchar,
  	"files" jsonb NOT NULL,
  	"message_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "build_messages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"project_id" integer NOT NULL,
  	"role" "enum_build_messages_role" NOT NULL,
  	"kind" "enum_build_messages_kind" DEFAULT 'change',
  	"text" varchar NOT NULL,
  	"steps" jsonb,
  	"status" "enum_build_messages_status" DEFAULT 'ok',
  	"version" numeric,
  	"credits" numeric DEFAULT 0,
  	"engine" varchar,
  	"cost_micros" numeric,
  	"input_tokens" numeric,
  	"output_tokens" numeric,
  	"cache_read_tokens" numeric,
  	"cache_write_tokens" numeric,
  	"author_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "build_credits" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"kind" "enum_build_credits_kind" NOT NULL,
  	"amount" numeric NOT NULL,
  	"reason" varchar,
  	"message_id" integer,
  	"period" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "build_projects_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "build_versions_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "build_messages_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "build_credits_id" integer;
  ALTER TABLE "build_projects" ADD CONSTRAINT "build_projects_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_projects" ADD CONSTRAINT "build_projects_app_id_launchpad_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_projects" ADD CONSTRAINT "build_projects_created_by_id_customers_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_versions" ADD CONSTRAINT "build_versions_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_versions" ADD CONSTRAINT "build_versions_project_id_build_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."build_projects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_versions" ADD CONSTRAINT "build_versions_message_id_build_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."build_messages"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_messages" ADD CONSTRAINT "build_messages_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_messages" ADD CONSTRAINT "build_messages_project_id_build_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."build_projects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_messages" ADD CONSTRAINT "build_messages_author_id_customers_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_credits" ADD CONSTRAINT "build_credits_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "build_credits" ADD CONSTRAINT "build_credits_message_id_build_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."build_messages"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "build_projects_organisation_idx" ON "build_projects" USING btree ("organisation_id");
  CREATE INDEX "build_projects_status_idx" ON "build_projects" USING btree ("status");
  CREATE INDEX "build_projects_app_idx" ON "build_projects" USING btree ("app_id");
  CREATE INDEX "build_projects_created_by_idx" ON "build_projects" USING btree ("created_by_id");
  CREATE INDEX "build_projects_updated_at_idx" ON "build_projects" USING btree ("updated_at");
  CREATE INDEX "build_projects_created_at_idx" ON "build_projects" USING btree ("created_at");
  CREATE INDEX "build_versions_organisation_idx" ON "build_versions" USING btree ("organisation_id");
  CREATE INDEX "build_versions_project_idx" ON "build_versions" USING btree ("project_id");
  CREATE INDEX "build_versions_number_idx" ON "build_versions" USING btree ("number");
  CREATE INDEX "build_versions_message_idx" ON "build_versions" USING btree ("message_id");
  CREATE INDEX "build_versions_updated_at_idx" ON "build_versions" USING btree ("updated_at");
  CREATE INDEX "build_versions_created_at_idx" ON "build_versions" USING btree ("created_at");
  CREATE INDEX "build_messages_organisation_idx" ON "build_messages" USING btree ("organisation_id");
  CREATE INDEX "build_messages_project_idx" ON "build_messages" USING btree ("project_id");
  CREATE INDEX "build_messages_author_idx" ON "build_messages" USING btree ("author_id");
  CREATE INDEX "build_messages_updated_at_idx" ON "build_messages" USING btree ("updated_at");
  CREATE INDEX "build_messages_created_at_idx" ON "build_messages" USING btree ("created_at");
  CREATE INDEX "build_credits_organisation_idx" ON "build_credits" USING btree ("organisation_id");
  CREATE INDEX "build_credits_kind_idx" ON "build_credits" USING btree ("kind");
  CREATE INDEX "build_credits_message_idx" ON "build_credits" USING btree ("message_id");
  CREATE INDEX "build_credits_period_idx" ON "build_credits" USING btree ("period");
  CREATE INDEX "build_credits_updated_at_idx" ON "build_credits" USING btree ("updated_at");
  CREATE INDEX "build_credits_created_at_idx" ON "build_credits" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_build_projects_fk" FOREIGN KEY ("build_projects_id") REFERENCES "public"."build_projects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_build_versions_fk" FOREIGN KEY ("build_versions_id") REFERENCES "public"."build_versions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_build_messages_fk" FOREIGN KEY ("build_messages_id") REFERENCES "public"."build_messages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_build_credits_fk" FOREIGN KEY ("build_credits_id") REFERENCES "public"."build_credits"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_build_projects_id_idx" ON "payload_locked_documents_rels" USING btree ("build_projects_id");
  CREATE INDEX "payload_locked_documents_rels_build_versions_id_idx" ON "payload_locked_documents_rels" USING btree ("build_versions_id");
  CREATE INDEX "payload_locked_documents_rels_build_messages_id_idx" ON "payload_locked_documents_rels" USING btree ("build_messages_id");
  CREATE INDEX "payload_locked_documents_rels_build_credits_id_idx" ON "payload_locked_documents_rels" USING btree ("build_credits_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "build_projects" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "build_versions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "build_messages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "build_credits" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "build_projects" CASCADE;
  DROP TABLE "build_versions" CASCADE;
  DROP TABLE "build_messages" CASCADE;
  DROP TABLE "build_credits" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_build_projects_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_build_versions_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_build_messages_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_build_credits_fk";
  
  DROP INDEX "payload_locked_documents_rels_build_projects_id_idx";
  DROP INDEX "payload_locked_documents_rels_build_versions_id_idx";
  DROP INDEX "payload_locked_documents_rels_build_messages_id_idx";
  DROP INDEX "payload_locked_documents_rels_build_credits_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "build_projects_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "build_versions_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "build_messages_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "build_credits_id";
  DROP TYPE "public"."enum_build_projects_stack";
  DROP TYPE "public"."enum_build_projects_status";
  DROP TYPE "public"."enum_build_messages_role";
  DROP TYPE "public"."enum_build_messages_kind";
  DROP TYPE "public"."enum_build_messages_status";
  DROP TYPE "public"."enum_build_credits_kind";`)
}
