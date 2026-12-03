import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_newsletter_subscribers_status" AS ENUM('subscribed', 'unsubscribed');
  CREATE TYPE "public"."enum_articles_category" AS ENUM('getting-started', 'tutorials', 'cloud-hosting', 'devops', 'security', 'wordpress', 'domains-dns', 'business-email', 'technology-trends');
  CREATE TYPE "public"."enum_articles_status" AS ENUM('draft', 'published');
  CREATE TABLE "newsletter_subscribers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"email" varchar NOT NULL,
  	"source" varchar,
  	"status" "enum_newsletter_subscribers_status" DEFAULT 'subscribed',
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "articles" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"subtitle" varchar,
  	"excerpt" varchar NOT NULL,
  	"category" "enum_articles_category" NOT NULL,
  	"author" varchar DEFAULT 'RemoteGeeks Editorial Team',
  	"featured_image_id" integer,
  	"body" varchar NOT NULL,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_canonical" varchar,
  	"status" "enum_articles_status" DEFAULT 'draft' NOT NULL,
  	"featured" boolean DEFAULT false,
  	"published_at" timestamp(3) with time zone,
  	"content_updated_at" timestamp(3) with time zone,
  	"reviewed_at" timestamp(3) with time zone,
  	"reading_time" numeric,
  	"helpful_yes" numeric DEFAULT 0,
  	"helpful_no" numeric DEFAULT 0,
  	"seed_hash" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "articles_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "articles_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"articles_id" integer
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "newsletter_subscribers_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "articles_id" integer;
  ALTER TABLE "resources" ADD COLUMN "hero_search_label" varchar;
  ALTER TABLE "resources" ADD COLUMN "hero_search_placeholder" varchar;
  ALTER TABLE "resources" ADD COLUMN "hero_search_submit" varchar;
  ALTER TABLE "resources" ADD COLUMN "featured_eyebrow" varchar;
  ALTER TABLE "resources" ADD COLUMN "featured_title" varchar;
  ALTER TABLE "resources" ADD COLUMN "tutorials_eyebrow" varchar;
  ALTER TABLE "resources" ADD COLUMN "tutorials_title" varchar;
  ALTER TABLE "resources" ADD COLUMN "tutorials_link_label" varchar;
  ALTER TABLE "resources" ADD COLUMN "articles_no_results_title" varchar;
  ALTER TABLE "resources" ADD COLUMN "articles_no_results_text" varchar;
  ALTER TABLE "resources" ADD COLUMN "articles_results_for" varchar;
  ALTER TABLE "resources" ADD COLUMN "articles_clear_search" varchar;
  ALTER TABLE "resources" ADD COLUMN "articles_previous" varchar;
  ALTER TABLE "resources" ADD COLUMN "articles_next" varchar;
  ALTER TABLE "resources" ADD COLUMN "articles_pages_label" varchar;
  ALTER TABLE "resources" ADD COLUMN "newsletter_error" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_breadcrumb_home" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_breadcrumb_root" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_toc_title" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_byline" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_published" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_updated" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_reviewed" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_min_read" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_related_title" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_previous" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_next" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_share_title" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_copy_link" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_copied" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_feedback_question" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_feedback_yes" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_feedback_no" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_feedback_thanks" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_support_label" varchar;
  ALTER TABLE "resources" ADD COLUMN "article_support_href" varchar;
  ALTER TABLE "articles" ADD CONSTRAINT "articles_featured_image_id_media_id_fk" FOREIGN KEY ("featured_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "articles_texts" ADD CONSTRAINT "articles_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "articles_rels" ADD CONSTRAINT "articles_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "articles_rels" ADD CONSTRAINT "articles_rels_articles_fk" FOREIGN KEY ("articles_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "newsletter_subscribers_email_idx" ON "newsletter_subscribers" USING btree ("email");
  CREATE INDEX "newsletter_subscribers_updated_at_idx" ON "newsletter_subscribers" USING btree ("updated_at");
  CREATE INDEX "newsletter_subscribers_created_at_idx" ON "newsletter_subscribers" USING btree ("created_at");
  CREATE UNIQUE INDEX "articles_slug_idx" ON "articles" USING btree ("slug");
  CREATE INDEX "articles_featured_image_idx" ON "articles" USING btree ("featured_image_id");
  CREATE INDEX "articles_updated_at_idx" ON "articles" USING btree ("updated_at");
  CREATE INDEX "articles_created_at_idx" ON "articles" USING btree ("created_at");
  CREATE INDEX "articles_texts_order_parent" ON "articles_texts" USING btree ("order","parent_id");
  CREATE INDEX "articles_rels_order_idx" ON "articles_rels" USING btree ("order");
  CREATE INDEX "articles_rels_parent_idx" ON "articles_rels" USING btree ("parent_id");
  CREATE INDEX "articles_rels_path_idx" ON "articles_rels" USING btree ("path");
  CREATE INDEX "articles_rels_articles_id_idx" ON "articles_rels" USING btree ("articles_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_newsletter_subscribers_fk" FOREIGN KEY ("newsletter_subscribers_id") REFERENCES "public"."newsletter_subscribers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_articles_fk" FOREIGN KEY ("articles_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_newsletter_subscribers_id_idx" ON "payload_locked_documents_rels" USING btree ("newsletter_subscribers_id");
  CREATE INDEX "payload_locked_documents_rels_articles_id_idx" ON "payload_locked_documents_rels" USING btree ("articles_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "newsletter_subscribers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "articles" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "articles_texts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "articles_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "newsletter_subscribers" CASCADE;
  DROP TABLE "articles" CASCADE;
  DROP TABLE "articles_texts" CASCADE;
  DROP TABLE "articles_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_newsletter_subscribers_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_articles_fk";
  
  DROP INDEX "payload_locked_documents_rels_newsletter_subscribers_id_idx";
  DROP INDEX "payload_locked_documents_rels_articles_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "newsletter_subscribers_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "articles_id";
  ALTER TABLE "resources" DROP COLUMN "hero_search_label";
  ALTER TABLE "resources" DROP COLUMN "hero_search_placeholder";
  ALTER TABLE "resources" DROP COLUMN "hero_search_submit";
  ALTER TABLE "resources" DROP COLUMN "featured_eyebrow";
  ALTER TABLE "resources" DROP COLUMN "featured_title";
  ALTER TABLE "resources" DROP COLUMN "tutorials_eyebrow";
  ALTER TABLE "resources" DROP COLUMN "tutorials_title";
  ALTER TABLE "resources" DROP COLUMN "tutorials_link_label";
  ALTER TABLE "resources" DROP COLUMN "articles_no_results_title";
  ALTER TABLE "resources" DROP COLUMN "articles_no_results_text";
  ALTER TABLE "resources" DROP COLUMN "articles_results_for";
  ALTER TABLE "resources" DROP COLUMN "articles_clear_search";
  ALTER TABLE "resources" DROP COLUMN "articles_previous";
  ALTER TABLE "resources" DROP COLUMN "articles_next";
  ALTER TABLE "resources" DROP COLUMN "articles_pages_label";
  ALTER TABLE "resources" DROP COLUMN "newsletter_error";
  ALTER TABLE "resources" DROP COLUMN "article_breadcrumb_home";
  ALTER TABLE "resources" DROP COLUMN "article_breadcrumb_root";
  ALTER TABLE "resources" DROP COLUMN "article_toc_title";
  ALTER TABLE "resources" DROP COLUMN "article_byline";
  ALTER TABLE "resources" DROP COLUMN "article_published";
  ALTER TABLE "resources" DROP COLUMN "article_updated";
  ALTER TABLE "resources" DROP COLUMN "article_reviewed";
  ALTER TABLE "resources" DROP COLUMN "article_min_read";
  ALTER TABLE "resources" DROP COLUMN "article_related_title";
  ALTER TABLE "resources" DROP COLUMN "article_previous";
  ALTER TABLE "resources" DROP COLUMN "article_next";
  ALTER TABLE "resources" DROP COLUMN "article_share_title";
  ALTER TABLE "resources" DROP COLUMN "article_copy_link";
  ALTER TABLE "resources" DROP COLUMN "article_copied";
  ALTER TABLE "resources" DROP COLUMN "article_feedback_question";
  ALTER TABLE "resources" DROP COLUMN "article_feedback_yes";
  ALTER TABLE "resources" DROP COLUMN "article_feedback_no";
  ALTER TABLE "resources" DROP COLUMN "article_feedback_thanks";
  ALTER TABLE "resources" DROP COLUMN "article_support_label";
  ALTER TABLE "resources" DROP COLUMN "article_support_href";
  DROP TYPE "public"."enum_newsletter_subscribers_status";
  DROP TYPE "public"."enum_articles_category";
  DROP TYPE "public"."enum_articles_status";`)
}
