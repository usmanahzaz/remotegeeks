import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_social_logins_provider" AS ENUM('google', 'github', 'linkedin');
  CREATE TABLE "social_logins" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"customer_id" integer NOT NULL,
  	"provider" "enum_social_logins_provider" NOT NULL,
  	"subject" varchar NOT NULL,
  	"email" varchar,
  	"linked_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "customers" ADD COLUMN "no_password" boolean DEFAULT false;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "social_logins_id" integer;
  ALTER TABLE "social_logins" ADD CONSTRAINT "social_logins_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action; -- by hand: removed with the customer (like passkeys)
  CREATE INDEX "social_logins_customer_idx" ON "social_logins" USING btree ("customer_id");
  CREATE INDEX "social_logins_subject_idx" ON "social_logins" USING btree ("subject");
  CREATE INDEX "social_logins_updated_at_idx" ON "social_logins" USING btree ("updated_at");
  CREATE INDEX "social_logins_created_at_idx" ON "social_logins" USING btree ("created_at");
  CREATE UNIQUE INDEX "provider_subject_idx" ON "social_logins" USING btree ("provider","subject");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_social_logins_fk" FOREIGN KEY ("social_logins_id") REFERENCES "public"."social_logins"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_social_logins_id_idx" ON "payload_locked_documents_rels" USING btree ("social_logins_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "social_logins" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "social_logins" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_social_logins_fk";
  
  DROP INDEX "payload_locked_documents_rels_social_logins_id_idx";
  ALTER TABLE "customers" DROP COLUMN "no_password";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "social_logins_id";
  DROP TYPE "public"."enum_social_logins_provider";`)
}
