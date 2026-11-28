import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "cloudflare_connections" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"account_name" varchar NOT NULL,
  	"account_id" varchar NOT NULL,
  	"token_last4" varchar,
  	"last_verified_at" timestamp(3) with time zone,
  	"token_encrypted" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "domains" ADD COLUMN "cloudflare_connection_id" integer;
  ALTER TABLE "domains" ADD COLUMN "cloudflare_zone_id" varchar;
  ALTER TABLE "domains" ADD COLUMN "cloudflare_status" varchar;
  ALTER TABLE "domains" ADD COLUMN "cloudflare_nameservers" jsonb;
  ALTER TABLE "domains" ADD COLUMN "cloudflare_connected_at" timestamp(3) with time zone;
  ALTER TABLE "domains" ADD COLUMN "cloudflare_checked_at" timestamp(3) with time zone;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "cloudflare_connections_id" integer;
  ALTER TABLE "cloudflare_connections" ADD CONSTRAINT "cloudflare_connections_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "cloudflare_connections_organisation_idx" ON "cloudflare_connections" USING btree ("organisation_id");
  CREATE INDEX "cloudflare_connections_account_id_idx" ON "cloudflare_connections" USING btree ("account_id");
  CREATE INDEX "cloudflare_connections_updated_at_idx" ON "cloudflare_connections" USING btree ("updated_at");
  CREATE INDEX "cloudflare_connections_created_at_idx" ON "cloudflare_connections" USING btree ("created_at");
  ALTER TABLE "domains" ADD CONSTRAINT "domains_cloudflare_connection_id_cloudflare_connections_id_fk" FOREIGN KEY ("cloudflare_connection_id") REFERENCES "public"."cloudflare_connections"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_cloudflare_connections_fk" FOREIGN KEY ("cloudflare_connections_id") REFERENCES "public"."cloudflare_connections"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "domains_cloudflare_cloudflare_connection_idx" ON "domains" USING btree ("cloudflare_connection_id");
  CREATE INDEX "payload_locked_documents_rels_cloudflare_connections_id_idx" ON "payload_locked_documents_rels" USING btree ("cloudflare_connections_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cloudflare_connections" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "cloudflare_connections" CASCADE;
  ALTER TABLE "domains" DROP CONSTRAINT "domains_cloudflare_connection_id_cloudflare_connections_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_cloudflare_connections_fk";
  
  DROP INDEX "domains_cloudflare_cloudflare_connection_idx";
  DROP INDEX "payload_locked_documents_rels_cloudflare_connections_id_idx";
  ALTER TABLE "domains" DROP COLUMN "cloudflare_connection_id";
  ALTER TABLE "domains" DROP COLUMN "cloudflare_zone_id";
  ALTER TABLE "domains" DROP COLUMN "cloudflare_status";
  ALTER TABLE "domains" DROP COLUMN "cloudflare_nameservers";
  ALTER TABLE "domains" DROP COLUMN "cloudflare_connected_at";
  ALTER TABLE "domains" DROP COLUMN "cloudflare_checked_at";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "cloudflare_connections_id";`)
}
