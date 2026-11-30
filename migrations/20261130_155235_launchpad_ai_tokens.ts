import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_launchpad_ai_messages_role" AS ENUM('user', 'assistant');
  CREATE TYPE "public"."enum_launchpad_api_tokens_scopes" AS ENUM('read', 'deploy', 'configure', 'domains');
  CREATE TABLE "launchpad_ai_messages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"app_id" integer,
  	"role" "enum_launchpad_ai_messages_role" NOT NULL,
  	"text" varchar NOT NULL,
  	"proposals" jsonb,
  	"engine" varchar,
  	"author_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "launchpad_api_tokens_scopes" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_launchpad_api_tokens_scopes",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "launchpad_api_tokens" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"name" varchar NOT NULL,
  	"prefix" varchar NOT NULL,
  	"token_hash" varchar NOT NULL,
  	"expires_at" timestamp(3) with time zone,
  	"last_used_at" timestamp(3) with time zone,
  	"revoked_at" timestamp(3) with time zone,
  	"created_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_ai_messages_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_api_tokens_id" integer;
  ALTER TABLE "launchpad_settings" ADD COLUMN "default_server_ref" varchar;
  ALTER TABLE "launchpad_settings" ADD COLUMN "ram_alert_percent" numeric DEFAULT 75;
  ALTER TABLE "launchpad_ai_messages" ADD CONSTRAINT "launchpad_ai_messages_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_ai_messages" ADD CONSTRAINT "launchpad_ai_messages_app_id_launchpad_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_ai_messages" ADD CONSTRAINT "launchpad_ai_messages_author_id_customers_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_api_tokens_scopes" ADD CONSTRAINT "launchpad_api_tokens_scopes_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."launchpad_api_tokens"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_api_tokens" ADD CONSTRAINT "launchpad_api_tokens_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_api_tokens" ADD CONSTRAINT "launchpad_api_tokens_created_by_id_customers_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "launchpad_ai_messages_organisation_idx" ON "launchpad_ai_messages" USING btree ("organisation_id");
  CREATE INDEX "launchpad_ai_messages_app_idx" ON "launchpad_ai_messages" USING btree ("app_id");
  CREATE INDEX "launchpad_ai_messages_author_idx" ON "launchpad_ai_messages" USING btree ("author_id");
  CREATE INDEX "launchpad_ai_messages_updated_at_idx" ON "launchpad_ai_messages" USING btree ("updated_at");
  CREATE INDEX "launchpad_ai_messages_created_at_idx" ON "launchpad_ai_messages" USING btree ("created_at");
  CREATE INDEX "launchpad_api_tokens_scopes_order_idx" ON "launchpad_api_tokens_scopes" USING btree ("order");
  CREATE INDEX "launchpad_api_tokens_scopes_parent_idx" ON "launchpad_api_tokens_scopes" USING btree ("parent_id");
  CREATE INDEX "launchpad_api_tokens_organisation_idx" ON "launchpad_api_tokens" USING btree ("organisation_id");
  CREATE UNIQUE INDEX "launchpad_api_tokens_token_hash_idx" ON "launchpad_api_tokens" USING btree ("token_hash");
  CREATE INDEX "launchpad_api_tokens_created_by_idx" ON "launchpad_api_tokens" USING btree ("created_by_id");
  CREATE INDEX "launchpad_api_tokens_updated_at_idx" ON "launchpad_api_tokens" USING btree ("updated_at");
  CREATE INDEX "launchpad_api_tokens_created_at_idx" ON "launchpad_api_tokens" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_ai_messages_fk" FOREIGN KEY ("launchpad_ai_messages_id") REFERENCES "public"."launchpad_ai_messages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_api_tokens_fk" FOREIGN KEY ("launchpad_api_tokens_id") REFERENCES "public"."launchpad_api_tokens"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_launchpad_ai_messages_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_ai_messages_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_api_tokens_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_api_tokens_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "launchpad_ai_messages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_api_tokens_scopes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_api_tokens" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "launchpad_ai_messages" CASCADE;
  DROP TABLE "launchpad_api_tokens_scopes" CASCADE;
  DROP TABLE "launchpad_api_tokens" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_ai_messages_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_api_tokens_fk";
  
  DROP INDEX "payload_locked_documents_rels_launchpad_ai_messages_id_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_api_tokens_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_ai_messages_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_api_tokens_id";
  ALTER TABLE "launchpad_settings" DROP COLUMN "default_server_ref";
  ALTER TABLE "launchpad_settings" DROP COLUMN "ram_alert_percent";
  DROP TYPE "public"."enum_launchpad_ai_messages_role";
  DROP TYPE "public"."enum_launchpad_api_tokens_scopes";`)
}
