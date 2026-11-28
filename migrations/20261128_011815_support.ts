import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_tickets_status" AS ENUM('open', 'waiting_customer', 'on_hold', 'closed');
  CREATE TYPE "public"."enum_tickets_category" AS ENUM('domains', 'email', 'billing', 'account', 'other');
  CREATE TYPE "public"."enum_tickets_priority" AS ENUM('normal', 'high', 'urgent');
  CREATE TYPE "public"."enum_ticket_messages_author_type" AS ENUM('customer', 'staff', 'system');
  CREATE TABLE "tickets" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"reference" varchar NOT NULL,
  	"subject" varchar NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"customer_id" integer,
  	"service_id" integer,
  	"status" "enum_tickets_status" DEFAULT 'open' NOT NULL,
  	"category" "enum_tickets_category" DEFAULT 'other' NOT NULL,
  	"priority" "enum_tickets_priority" DEFAULT 'normal',
  	"assignee_id" integer,
  	"reply" varchar,
  	"reply_internal" boolean,
  	"last_message_at" timestamp(3) with time zone,
  	"last_customer_message_at" timestamp(3) with time zone,
  	"closed_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "ticket_messages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"ticket_id" integer NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"author_type" "enum_ticket_messages_author_type" NOT NULL,
  	"author_name" varchar,
  	"customer_id" integer,
  	"staff_user_id" integer,
  	"body" varchar NOT NULL,
  	"internal" boolean,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "ticket_messages_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"ticket_files_id" integer
  );
  
  CREATE TABLE "ticket_files" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "tickets_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "ticket_messages_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "ticket_files_id" integer;
  ALTER TABLE "tickets" ADD CONSTRAINT "tickets_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "tickets" ADD CONSTRAINT "tickets_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "tickets" ADD CONSTRAINT "tickets_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_staff_user_id_users_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "ticket_messages_rels" ADD CONSTRAINT "ticket_messages_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."ticket_messages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ticket_messages_rels" ADD CONSTRAINT "ticket_messages_rels_ticket_files_fk" FOREIGN KEY ("ticket_files_id") REFERENCES "public"."ticket_files"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ticket_files" ADD CONSTRAINT "ticket_files_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "tickets_reference_idx" ON "tickets" USING btree ("reference");
  CREATE INDEX "tickets_organisation_idx" ON "tickets" USING btree ("organisation_id");
  CREATE INDEX "tickets_customer_idx" ON "tickets" USING btree ("customer_id");
  CREATE INDEX "tickets_service_idx" ON "tickets" USING btree ("service_id");
  CREATE INDEX "tickets_status_idx" ON "tickets" USING btree ("status");
  CREATE INDEX "tickets_assignee_idx" ON "tickets" USING btree ("assignee_id");
  CREATE INDEX "tickets_last_message_at_idx" ON "tickets" USING btree ("last_message_at");
  CREATE INDEX "tickets_updated_at_idx" ON "tickets" USING btree ("updated_at");
  CREATE INDEX "tickets_created_at_idx" ON "tickets" USING btree ("created_at");
  CREATE INDEX "ticket_messages_ticket_idx" ON "ticket_messages" USING btree ("ticket_id");
  CREATE INDEX "ticket_messages_organisation_idx" ON "ticket_messages" USING btree ("organisation_id");
  CREATE INDEX "ticket_messages_customer_idx" ON "ticket_messages" USING btree ("customer_id");
  CREATE INDEX "ticket_messages_staff_user_idx" ON "ticket_messages" USING btree ("staff_user_id");
  CREATE INDEX "ticket_messages_internal_idx" ON "ticket_messages" USING btree ("internal");
  CREATE INDEX "ticket_messages_updated_at_idx" ON "ticket_messages" USING btree ("updated_at");
  CREATE INDEX "ticket_messages_created_at_idx" ON "ticket_messages" USING btree ("created_at");
  CREATE INDEX "ticket_messages_rels_order_idx" ON "ticket_messages_rels" USING btree ("order");
  CREATE INDEX "ticket_messages_rels_parent_idx" ON "ticket_messages_rels" USING btree ("parent_id");
  CREATE INDEX "ticket_messages_rels_path_idx" ON "ticket_messages_rels" USING btree ("path");
  CREATE INDEX "ticket_messages_rels_ticket_files_id_idx" ON "ticket_messages_rels" USING btree ("ticket_files_id");
  CREATE INDEX "ticket_files_organisation_idx" ON "ticket_files" USING btree ("organisation_id");
  CREATE INDEX "ticket_files_updated_at_idx" ON "ticket_files" USING btree ("updated_at");
  CREATE INDEX "ticket_files_created_at_idx" ON "ticket_files" USING btree ("created_at");
  CREATE UNIQUE INDEX "ticket_files_filename_idx" ON "ticket_files" USING btree ("filename");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_tickets_fk" FOREIGN KEY ("tickets_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_ticket_messages_fk" FOREIGN KEY ("ticket_messages_id") REFERENCES "public"."ticket_messages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_ticket_files_fk" FOREIGN KEY ("ticket_files_id") REFERENCES "public"."ticket_files"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_tickets_id_idx" ON "payload_locked_documents_rels" USING btree ("tickets_id");
  CREATE INDEX "payload_locked_documents_rels_ticket_messages_id_idx" ON "payload_locked_documents_rels" USING btree ("ticket_messages_id");
  CREATE INDEX "payload_locked_documents_rels_ticket_files_id_idx" ON "payload_locked_documents_rels" USING btree ("ticket_files_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "tickets" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ticket_messages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ticket_messages_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ticket_files" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "tickets" CASCADE;
  DROP TABLE "ticket_messages" CASCADE;
  DROP TABLE "ticket_messages_rels" CASCADE;
  DROP TABLE "ticket_files" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_tickets_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_ticket_messages_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_ticket_files_fk";
  
  DROP INDEX "payload_locked_documents_rels_tickets_id_idx";
  DROP INDEX "payload_locked_documents_rels_ticket_messages_id_idx";
  DROP INDEX "payload_locked_documents_rels_ticket_files_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "tickets_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "ticket_messages_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "ticket_files_id";
  DROP TYPE "public"."enum_tickets_status";
  DROP TYPE "public"."enum_tickets_category";
  DROP TYPE "public"."enum_tickets_priority";
  DROP TYPE "public"."enum_ticket_messages_author_type";`)
}
