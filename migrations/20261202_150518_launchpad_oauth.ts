import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_launchpad_oauth_grants_scopes" AS ENUM('read', 'deploy', 'configure', 'domains');
  CREATE TABLE "launchpad_oauth_clients" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"client_id" varchar NOT NULL,
  	"secret_hash" varchar,
  	"redirect_uris" jsonb NOT NULL,
  	"client_uri" varchar,
  	"registered_from_ip" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "launchpad_oauth_grants_scopes" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_launchpad_oauth_grants_scopes",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "launchpad_oauth_grants" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"client_id" integer NOT NULL,
  	"client_name" varchar,
  	"customer_id" integer NOT NULL,
  	"resource" varchar NOT NULL,
  	"redirect_uri" varchar,
  	"code_hash" varchar,
  	"code_challenge" varchar,
  	"code_expires_at" timestamp(3) with time zone,
  	"access_hash" varchar,
  	"access_expires_at" timestamp(3) with time zone,
  	"refresh_hash" varchar,
  	"previous_refresh_hash" varchar,
  	"rotated_at" timestamp(3) with time zone,
  	"refresh_expires_at" timestamp(3) with time zone,
  	"approved_at" timestamp(3) with time zone,
  	"last_used_at" timestamp(3) with time zone,
  	"revoked_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_oauth_clients_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_oauth_grants_id" integer;
  ALTER TABLE "launchpad_oauth_grants_scopes" ADD CONSTRAINT "launchpad_oauth_grants_scopes_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."launchpad_oauth_grants"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_oauth_grants" ADD CONSTRAINT "launchpad_oauth_grants_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_oauth_grants" ADD CONSTRAINT "launchpad_oauth_grants_client_id_launchpad_oauth_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."launchpad_oauth_clients"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_oauth_grants" ADD CONSTRAINT "launchpad_oauth_grants_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "launchpad_oauth_clients_client_id_idx" ON "launchpad_oauth_clients" USING btree ("client_id");
  CREATE INDEX "launchpad_oauth_clients_updated_at_idx" ON "launchpad_oauth_clients" USING btree ("updated_at");
  CREATE INDEX "launchpad_oauth_clients_created_at_idx" ON "launchpad_oauth_clients" USING btree ("created_at");
  CREATE INDEX "launchpad_oauth_grants_scopes_order_idx" ON "launchpad_oauth_grants_scopes" USING btree ("order");
  CREATE INDEX "launchpad_oauth_grants_scopes_parent_idx" ON "launchpad_oauth_grants_scopes" USING btree ("parent_id");
  CREATE INDEX "launchpad_oauth_grants_organisation_idx" ON "launchpad_oauth_grants" USING btree ("organisation_id");
  CREATE INDEX "launchpad_oauth_grants_client_idx" ON "launchpad_oauth_grants" USING btree ("client_id");
  CREATE INDEX "launchpad_oauth_grants_customer_idx" ON "launchpad_oauth_grants" USING btree ("customer_id");
  CREATE INDEX "launchpad_oauth_grants_code_hash_idx" ON "launchpad_oauth_grants" USING btree ("code_hash");
  CREATE INDEX "launchpad_oauth_grants_access_hash_idx" ON "launchpad_oauth_grants" USING btree ("access_hash");
  CREATE INDEX "launchpad_oauth_grants_refresh_hash_idx" ON "launchpad_oauth_grants" USING btree ("refresh_hash");
  CREATE INDEX "launchpad_oauth_grants_previous_refresh_hash_idx" ON "launchpad_oauth_grants" USING btree ("previous_refresh_hash");
  CREATE INDEX "launchpad_oauth_grants_updated_at_idx" ON "launchpad_oauth_grants" USING btree ("updated_at");
  CREATE INDEX "launchpad_oauth_grants_created_at_idx" ON "launchpad_oauth_grants" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_oauth_clients_fk" FOREIGN KEY ("launchpad_oauth_clients_id") REFERENCES "public"."launchpad_oauth_clients"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_oauth_grants_fk" FOREIGN KEY ("launchpad_oauth_grants_id") REFERENCES "public"."launchpad_oauth_grants"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_launchpad_oauth_clients_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_oauth_clients_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_oauth_grants_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_oauth_grants_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "launchpad_oauth_clients" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_oauth_grants_scopes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_oauth_grants" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "launchpad_oauth_clients" CASCADE;
  DROP TABLE "launchpad_oauth_grants_scopes" CASCADE;
  DROP TABLE "launchpad_oauth_grants" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_oauth_clients_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_oauth_grants_fk";
  
  DROP INDEX "payload_locked_documents_rels_launchpad_oauth_clients_id_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_oauth_grants_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_oauth_clients_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_oauth_grants_id";
  DROP TYPE "public"."enum_launchpad_oauth_grants_scopes";`)
}
