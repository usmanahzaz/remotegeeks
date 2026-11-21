import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_memberships_role" AS ENUM('owner', 'developer', 'billing', 'readonly');
  CREATE TYPE "public"."enum_users_role" AS ENUM('owner', 'admin', 'support', 'billing', 'content');
  CREATE TYPE "public"."enum_audit_log_actor_type" AS ENUM('staff', 'customer', 'system', 'anonymous');
  CREATE TYPE "public"."enum_site_settings_hosting_menu_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_home_dashboard_website_tools_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_home_customers_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_home_deploy_steps_log_tone" AS ENUM('muted', 'green', 'plain', 'accent', 'amber');
  CREATE TYPE "public"."enum_home_infrastructure_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_web_hosting_hero_panel_tools_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_web_hosting_performance_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_web_hosting_wordpress_rows_tone" AS ENUM('green', 'muted');
  CREATE TYPE "public"."enum_web_hosting_management_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_cloud_hosting_infrastructure_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_cloud_hosting_infrastructure_items_extra_kind" AS ENUM('code', 'chips', 'domain', 'instances');
  CREATE TYPE "public"."enum_cloud_hosting_github_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_cloud_hosting_languages_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_docs_pages_cloud_quick_blocks_type" AS ENUM('heading', 'text', 'code', 'tip');
  CREATE TYPE "public"."enum_docs_pages_web_quick_blocks_type" AS ENUM('heading', 'text', 'code', 'tip');
  CREATE TYPE "public"."enum_resources_links_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_resources_articles_items_category" AS ENUM('Guides', 'Tutorials', 'WordPress', 'Migration');
  CREATE TYPE "public"."enum_about_principles_items_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_contact_channels_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TYPE "public"."enum_contact_form_fields_type" AS ENUM('email');
  CREATE TYPE "public"."enum_contact_office_icon" AS ENUM('check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout', 'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock', 'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend');
  CREATE TABLE "customers_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "customers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"last_login_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"reset_password_requested_at" timestamp(3) with time zone,
  	"_verified" boolean,
  	"_verificationtoken" varchar,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
  CREATE TABLE "organisations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"billing_email" varchar,
  	"billing_address_line1" varchar,
  	"billing_address_line2" varchar,
  	"billing_address_city" varchar,
  	"billing_address_postal_code" varchar,
  	"billing_address_country" varchar,
  	"tax_id" varchar,
  	"stripe_customer_id" varchar,
  	"staff_notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "memberships" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"customer_id" integer NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"role" "enum_memberships_role" DEFAULT 'owner' NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "contact_submissions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"topic" varchar,
  	"name" varchar,
  	"email" varchar,
  	"company" varchar,
  	"website" varchar,
  	"message" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "media" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"alt" varchar,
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
  
  CREATE TABLE "users_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "users" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"role" "enum_users_role" DEFAULT 'support' NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"reset_password_requested_at" timestamp(3) with time zone,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
  CREATE TABLE "audit_log" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"action" varchar NOT NULL,
  	"actor_type" "enum_audit_log_actor_type",
  	"actor_id" varchar,
  	"actor_email" varchar,
  	"entity" varchar,
  	"entity_id" varchar,
  	"ip" varchar,
  	"user_agent" varchar,
  	"meta" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_kv" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"data" jsonb NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"global_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"customers_id" integer,
  	"organisations_id" integer,
  	"memberships_id" integer,
  	"contact_submissions_id" integer,
  	"media_id" integer,
  	"users_id" integer,
  	"audit_log_id" integer
  );
  
  CREATE TABLE "payload_preferences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar,
  	"value" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"customers_id" integer,
  	"users_id" integer
  );
  
  CREATE TABLE "payload_migrations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"batch" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "site_settings_nav" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar
  );
  
  CREATE TABLE "site_settings_hosting_menu_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar,
  	"icon" "enum_site_settings_hosting_menu_items_icon",
  	"text" varchar
  );
  
  CREATE TABLE "site_settings_footer_columns_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"href" varchar
  );
  
  CREATE TABLE "site_settings_footer_columns" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar
  );
  
  CREATE TABLE "site_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"tagline" varchar,
  	"description" varchar,
  	"logo_id" integer,
  	"login_href" varchar,
  	"get_started_href" varchar,
  	"hosting_menu_label" varchar,
  	"hosting_menu_footer_text" varchar,
  	"hosting_menu_footer_link_label" varchar,
  	"hosting_menu_footer_link_href" varchar,
  	"footer_copyright" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "home_dashboard_services" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"meta" varchar,
  	"status" varchar,
  	"live" boolean
  );
  
  CREATE TABLE "home_dashboard_log" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"time" varchar,
  	"tag" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "home_dashboard_website_stats" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"value" varchar,
  	"sub" varchar
  );
  
  CREATE TABLE "home_dashboard_website_tools" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_home_dashboard_website_tools_icon",
  	"label" varchar
  );
  
  CREATE TABLE "home_stack_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "home_products_web_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "home_products_web_chips" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "home_products_cloud_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "home_compare_rows" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"web" varchar,
  	"cloud" varchar
  );
  
  CREATE TABLE "home_customers_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_home_customers_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "home_deploy_steps_log" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar,
  	"tone" "enum_home_deploy_steps_log_tone"
  );
  
  CREATE TABLE "home_deploy_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"text" varchar,
  	"file" varchar
  );
  
  CREATE TABLE "home_ai_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "home_infrastructure_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_home_infrastructure_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "home_pricing_tabs_plans_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "home_pricing_tabs_plans" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"blurb" varchar,
  	"price" varchar,
  	"unit" varchar,
  	"cta" varchar,
  	"featured" boolean
  );
  
  CREATE TABLE "home_pricing_tabs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar,
  	"label" varchar,
  	"link_label" varchar,
  	"link_href" varchar
  );
  
  CREATE TABLE "home_faq_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"q" varchar,
  	"a" varchar
  );
  
  CREATE TABLE "home" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"hero_badge_label" varchar,
  	"hero_badge_text" varchar,
  	"hero_badge_href" varchar,
  	"hero_title" varchar,
  	"hero_title_accent" varchar,
  	"hero_lead" varchar,
  	"hero_primary_label" varchar,
  	"hero_primary_href" varchar,
  	"hero_secondary_label" varchar,
  	"hero_secondary_href" varchar,
  	"dashboard_bars" jsonb,
  	"dashboard_website_domain" varchar,
  	"dashboard_website_meta" varchar,
  	"stack_label" varchar,
  	"products_eyebrow" varchar,
  	"products_title" varchar,
  	"products_lead" varchar,
  	"products_web_label" varchar,
  	"products_web_title" varchar,
  	"products_web_text" varchar,
  	"products_web_link_label" varchar,
  	"products_web_link_href" varchar,
  	"products_cloud_label" varchar,
  	"products_cloud_title" varchar,
  	"products_cloud_text" varchar,
  	"products_cloud_link_label" varchar,
  	"products_cloud_link_href" varchar,
  	"products_cloud_command" varchar,
  	"products_cloud_result" varchar,
  	"compare_eyebrow" varchar,
  	"compare_title" varchar,
  	"compare_lead" varchar,
  	"customers_eyebrow" varchar,
  	"customers_title" varchar,
  	"deploy_eyebrow" varchar,
  	"deploy_title" varchar,
  	"ai_eyebrow" varchar,
  	"ai_title" varchar,
  	"ai_text" varchar,
  	"ai_link_label" varchar,
  	"ai_link_href" varchar,
  	"ai_domain" varchar,
  	"infrastructure_eyebrow" varchar,
  	"infrastructure_title" varchar,
  	"infrastructure_lead" varchar,
  	"pricing_eyebrow" varchar,
  	"pricing_title" varchar,
  	"pricing_lead" varchar,
  	"faq_eyebrow" varchar,
  	"faq_title" varchar,
  	"cta_title" varchar,
  	"cta_text" varchar,
  	"cta_primary_label" varchar,
  	"cta_primary_href" varchar,
  	"cta_secondary_label" varchar,
  	"cta_secondary_href" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "web_hosting_hero_panel_stats" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"value" varchar,
  	"sub" varchar
  );
  
  CREATE TABLE "web_hosting_hero_panel_tools" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_web_hosting_hero_panel_tools_icon",
  	"label" varchar
  );
  
  CREATE TABLE "web_hosting_plans_billing" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar,
  	"label" varchar,
  	"unit" varchar
  );
  
  CREATE TABLE "web_hosting_plans_items_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "web_hosting_plans_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"blurb" varchar,
  	"price" varchar,
  	"unit" varchar,
  	"cta" varchar,
  	"featured" boolean
  );
  
  CREATE TABLE "web_hosting_performance_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_web_hosting_performance_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "web_hosting_wordpress_rows" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"value" varchar,
  	"tone" "enum_web_hosting_wordpress_rows_tone"
  );
  
  CREATE TABLE "web_hosting_email_mailboxes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"initial" varchar,
  	"address" varchar,
  	"meta" varchar,
  	"accent" boolean
  );
  
  CREATE TABLE "web_hosting_management_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_web_hosting_management_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "web_hosting_migration_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "web_hosting_faq_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"q" varchar,
  	"a" varchar
  );
  
  CREATE TABLE "web_hosting" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"meta_title" varchar,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_title_accent" varchar,
  	"hero_lead" varchar,
  	"hero_primary_label" varchar,
  	"hero_primary_href" varchar,
  	"hero_secondary_label" varchar,
  	"hero_secondary_href" varchar,
  	"hero_panel_domain" varchar,
  	"hero_panel_meta" varchar,
  	"hero_panel_status" varchar,
  	"hero_panel_cpanel_label" varchar,
  	"hero_panel_cpanel_tag" varchar,
  	"plans_eyebrow" varchar,
  	"plans_title" varchar,
  	"plans_lead" varchar,
  	"plans_billing_label" varchar,
  	"plans_default_billing" varchar,
  	"performance_eyebrow" varchar,
  	"performance_title" varchar,
  	"performance_lead" varchar,
  	"wordpress_label" varchar,
  	"wordpress_title" varchar,
  	"wordpress_text" varchar,
  	"wordpress_toggle_label" varchar,
  	"wordpress_toggle_on" boolean,
  	"email_label" varchar,
  	"email_title" varchar,
  	"email_text" varchar,
  	"email_create" varchar,
  	"management_eyebrow" varchar,
  	"management_title" varchar,
  	"management_lead" varchar,
  	"migration_eyebrow" varchar,
  	"migration_title" varchar,
  	"migration_text" varchar,
  	"migration_cta_label" varchar,
  	"migration_cta_href" varchar,
  	"faq_eyebrow" varchar,
  	"faq_title" varchar,
  	"faq_note_before" varchar,
  	"faq_note_link_label" varchar,
  	"faq_note_link_href" varchar,
  	"faq_note_after" varchar,
  	"cta_title" varchar,
  	"cta_text" varchar,
  	"cta_primary_label" varchar,
  	"cta_primary_href" varchar,
  	"cta_secondary_label" varchar,
  	"cta_secondary_href" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "cloud_hosting_canvas_tabs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "cloud_hosting_canvas_panel_tabs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "cloud_hosting_canvas_services" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"mono" varchar,
  	"sub" varchar,
  	"status" varchar,
  	"url" varchar,
  	"commit" varchar,
  	"sha" varchar,
  	"log1" varchar,
  	"log2" varchar
  );
  
  CREATE TABLE "cloud_hosting_github_commits" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"message" varchar,
  	"sha" varchar
  );
  
  CREATE TABLE "cloud_hosting_languages_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"mono" varchar,
  	"label" varchar
  );
  
  CREATE TABLE "cloud_hosting_infrastructure_items_extra_chips" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "cloud_hosting_infrastructure_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_cloud_hosting_infrastructure_items_icon",
  	"title" varchar,
  	"text" varchar,
  	"extra_kind" "enum_cloud_hosting_infrastructure_items_extra_kind",
  	"extra_code" varchar,
  	"extra_domain" varchar,
  	"extra_status" varchar,
  	"extra_label" varchar,
  	"extra_active" numeric,
  	"extra_total" numeric
  );
  
  CREATE TABLE "cloud_hosting_pricing_plans_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "cloud_hosting_pricing_plans" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"blurb" varchar,
  	"price" varchar,
  	"unit" varchar,
  	"cta" varchar,
  	"featured" boolean
  );
  
  CREATE TABLE "cloud_hosting_faq_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"q" varchar,
  	"a" varchar
  );
  
  CREATE TABLE "cloud_hosting" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"meta_title" varchar,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_title_accent" varchar,
  	"hero_lead" varchar,
  	"hero_primary_label" varchar,
  	"hero_primary_href" varchar,
  	"hero_secondary_label" varchar,
  	"hero_secondary_href" varchar,
  	"canvas_workspace" varchar,
  	"canvas_project" varchar,
  	"canvas_new_service" varchar,
  	"canvas_active_label" varchar,
  	"canvas_active_meta" varchar,
  	"canvas_branch" varchar,
  	"canvas_previous_commit" varchar,
  	"canvas_previous_status" varchar,
  	"canvas_previous_meta" varchar,
  	"canvas_logs_label" varchar,
  	"canvas_healthy" varchar,
  	"canvas_hint" varchar,
  	"github_icon" "enum_cloud_hosting_github_icon",
  	"github_label" varchar,
  	"github_title" varchar,
  	"github_text" varchar,
  	"languages_icon" "enum_cloud_hosting_languages_icon",
  	"languages_label" varchar,
  	"languages_title" varchar,
  	"languages_text" varchar,
  	"infrastructure_eyebrow" varchar,
  	"infrastructure_title" varchar,
  	"pricing_eyebrow" varchar,
  	"pricing_title" varchar,
  	"pricing_lead" varchar,
  	"faq_eyebrow" varchar,
  	"faq_title" varchar,
  	"faq_note_before" varchar,
  	"faq_note_link_label" varchar,
  	"faq_note_link_href" varchar,
  	"faq_note_after" varchar,
  	"cta_title" varchar,
  	"cta_text" varchar,
  	"cta_primary_label" varchar,
  	"cta_primary_href" varchar,
  	"cta_secondary_label" varchar,
  	"cta_secondary_href" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "docs_nav_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"key" varchar,
  	"label" varchar,
  	"page" varchar
  );
  
  CREATE TABLE "docs_nav" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar
  );
  
  CREATE TABLE "docs_pages_cloud_quick_toc" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"anchor_id" varchar,
  	"label" varchar
  );
  
  CREATE TABLE "docs_pages_cloud_quick_blocks" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"type" "enum_docs_pages_cloud_quick_blocks_type",
  	"anchor_id" varchar,
  	"text" varchar,
  	"lines" jsonb,
  	"label" varchar
  );
  
  CREATE TABLE "docs_pages_web_quick_toc" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"anchor_id" varchar,
  	"label" varchar
  );
  
  CREATE TABLE "docs_pages_web_quick_blocks" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"type" "enum_docs_pages_web_quick_blocks_type",
  	"anchor_id" varchar,
  	"text" varchar,
  	"lines" jsonb,
  	"label" varchar
  );
  
  CREATE TABLE "docs" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"breadcrumb_root" varchar,
  	"nav_label" varchar,
  	"toc_title" varchar,
  	"default_item" varchar,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_title_accent" varchar,
  	"hero_search_label" varchar,
  	"hero_search_placeholder" varchar,
  	"hero_search_shortcut" varchar,
  	"pages_cloud_quick_slug" varchar,
  	"pages_cloud_quick_section" varchar,
  	"pages_cloud_quick_title" varchar,
  	"pages_cloud_quick_lede" varchar,
  	"pages_web_quick_slug" varchar,
  	"pages_web_quick_section" varchar,
  	"pages_web_quick_title" varchar,
  	"pages_web_quick_lede" varchar,
  	"search_empty_title" varchar,
  	"search_empty_text" varchar,
  	"search_clear" varchar,
  	"feedback_question" varchar,
  	"feedback_yes" varchar,
  	"feedback_no" varchar,
  	"feedback_thanks" varchar,
  	"feedback_support_label" varchar,
  	"feedback_support_href" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "resources_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_resources_links_icon",
  	"title" varchar,
  	"text" varchar,
  	"link_label" varchar,
  	"link_href" varchar
  );
  
  CREATE TABLE "resources_articles_categories" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "resources_articles_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"slug" varchar,
  	"title" varchar,
  	"category" "enum_resources_articles_items_category",
  	"read_time" varchar,
  	"excerpt" varchar,
  	"image_id" integer,
  	"href" varchar
  );
  
  CREATE TABLE "resources" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_title_accent" varchar,
  	"hero_lead" varchar,
  	"hero_primary_label" varchar,
  	"hero_primary_href" varchar,
  	"hero_secondary_label" varchar,
  	"hero_secondary_href" varchar,
  	"hero_image_src_id" integer,
  	"hero_image_alt" varchar,
  	"hero_backdrop_id" integer,
  	"articles_eyebrow" varchar,
  	"articles_title" varchar,
  	"articles_filter_label" varchar,
  	"articles_all_label" varchar,
  	"articles_empty_title" varchar,
  	"articles_empty_text" varchar,
  	"newsletter_title" varchar,
  	"newsletter_text" varchar,
  	"newsletter_email_label" varchar,
  	"newsletter_placeholder" varchar,
  	"newsletter_submit" varchar,
  	"newsletter_done" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "about_mission_paragraphs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar
  );
  
  CREATE TABLE "about_principles_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_about_principles_items_icon",
  	"title" varchar,
  	"text" varchar
  );
  
  CREATE TABLE "about_story_milestones" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"year" varchar,
  	"title" varchar,
  	"text" varchar,
  	"current" boolean
  );
  
  CREATE TABLE "about" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_title_accent" varchar,
  	"hero_lead" varchar,
  	"hero_image_src_id" integer,
  	"hero_image_alt" varchar,
  	"mission_eyebrow" varchar,
  	"mission_title" varchar,
  	"principles_eyebrow" varchar,
  	"principles_title" varchar,
  	"story_eyebrow" varchar,
  	"story_title" varchar,
  	"cta_title" varchar,
  	"cta_text" varchar,
  	"cta_primary_label" varchar,
  	"cta_primary_href" varchar,
  	"cta_secondary_label" varchar,
  	"cta_secondary_href" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "contact_channels" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"icon" "enum_contact_channels_icon",
  	"title" varchar,
  	"text" varchar,
  	"href" varchar
  );
  
  CREATE TABLE "contact_form_topics" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"value" varchar,
  	"label" varchar
  );
  
  CREATE TABLE "contact_form_fields" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"label" varchar,
  	"auto_complete" varchar,
  	"placeholder" varchar,
  	"type" "enum_contact_form_fields_type",
  	"optional" boolean
  );
  
  CREATE TABLE "contact" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_lead" varchar,
  	"form_topic_label" varchar,
  	"form_topic_aria" varchar,
  	"form_default_topic" varchar,
  	"form_optional_label" varchar,
  	"form_message_name" varchar,
  	"form_message_label" varchar,
  	"form_message_placeholder" varchar,
  	"form_message_multiline" boolean,
  	"form_consent_before" varchar,
  	"form_consent_link_label" varchar,
  	"form_consent_link_href" varchar,
  	"form_consent_after" varchar,
  	"form_submit" varchar,
  	"form_pending" varchar,
  	"form_errors_name_required" varchar,
  	"form_errors_email_required" varchar,
  	"form_errors_email_invalid" varchar,
  	"form_errors_message_required" varchar,
  	"form_errors_generic" varchar,
  	"form_success_title" varchar,
  	"form_success_text" varchar,
  	"form_success_again" varchar,
  	"image_src_id" integer,
  	"image_alt" varchar,
  	"office_icon" "enum_contact_office_icon",
  	"office_title" varchar,
  	"office_text" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "customers_sessions" ADD CONSTRAINT "customers_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "users_sessions" ADD CONSTRAINT "users_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_customers_fk" FOREIGN KEY ("customers_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_organisations_fk" FOREIGN KEY ("organisations_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_memberships_fk" FOREIGN KEY ("memberships_id") REFERENCES "public"."memberships"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_contact_submissions_fk" FOREIGN KEY ("contact_submissions_id") REFERENCES "public"."contact_submissions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_audit_log_fk" FOREIGN KEY ("audit_log_id") REFERENCES "public"."audit_log"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_customers_fk" FOREIGN KEY ("customers_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_nav" ADD CONSTRAINT "site_settings_nav_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_hosting_menu_items" ADD CONSTRAINT "site_settings_hosting_menu_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_footer_columns_links" ADD CONSTRAINT "site_settings_footer_columns_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings_footer_columns"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_footer_columns" ADD CONSTRAINT "site_settings_footer_columns_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_logo_id_media_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "home_dashboard_services" ADD CONSTRAINT "home_dashboard_services_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_dashboard_log" ADD CONSTRAINT "home_dashboard_log_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_dashboard_website_stats" ADD CONSTRAINT "home_dashboard_website_stats_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_dashboard_website_tools" ADD CONSTRAINT "home_dashboard_website_tools_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_stack_items" ADD CONSTRAINT "home_stack_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_products_web_features" ADD CONSTRAINT "home_products_web_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_products_web_chips" ADD CONSTRAINT "home_products_web_chips_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_products_cloud_features" ADD CONSTRAINT "home_products_cloud_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_compare_rows" ADD CONSTRAINT "home_compare_rows_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_customers_items" ADD CONSTRAINT "home_customers_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_deploy_steps_log" ADD CONSTRAINT "home_deploy_steps_log_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_deploy_steps"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_deploy_steps" ADD CONSTRAINT "home_deploy_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_ai_features" ADD CONSTRAINT "home_ai_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_infrastructure_items" ADD CONSTRAINT "home_infrastructure_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_pricing_tabs_plans_features" ADD CONSTRAINT "home_pricing_tabs_plans_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_pricing_tabs_plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_pricing_tabs_plans" ADD CONSTRAINT "home_pricing_tabs_plans_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_pricing_tabs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_pricing_tabs" ADD CONSTRAINT "home_pricing_tabs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_faq_items" ADD CONSTRAINT "home_faq_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_hero_panel_stats" ADD CONSTRAINT "web_hosting_hero_panel_stats_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_hero_panel_tools" ADD CONSTRAINT "web_hosting_hero_panel_tools_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_plans_billing" ADD CONSTRAINT "web_hosting_plans_billing_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_plans_items_features" ADD CONSTRAINT "web_hosting_plans_items_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting_plans_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_plans_items" ADD CONSTRAINT "web_hosting_plans_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_performance_items" ADD CONSTRAINT "web_hosting_performance_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_wordpress_rows" ADD CONSTRAINT "web_hosting_wordpress_rows_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_email_mailboxes" ADD CONSTRAINT "web_hosting_email_mailboxes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_management_items" ADD CONSTRAINT "web_hosting_management_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_migration_steps" ADD CONSTRAINT "web_hosting_migration_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "web_hosting_faq_items" ADD CONSTRAINT "web_hosting_faq_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."web_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_canvas_tabs" ADD CONSTRAINT "cloud_hosting_canvas_tabs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_canvas_panel_tabs" ADD CONSTRAINT "cloud_hosting_canvas_panel_tabs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_canvas_services" ADD CONSTRAINT "cloud_hosting_canvas_services_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_github_commits" ADD CONSTRAINT "cloud_hosting_github_commits_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_languages_items" ADD CONSTRAINT "cloud_hosting_languages_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_infrastructure_items_extra_chips" ADD CONSTRAINT "cloud_hosting_infrastructure_items_extra_chips_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting_infrastructure_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_infrastructure_items" ADD CONSTRAINT "cloud_hosting_infrastructure_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_pricing_plans_features" ADD CONSTRAINT "cloud_hosting_pricing_plans_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting_pricing_plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_pricing_plans" ADD CONSTRAINT "cloud_hosting_pricing_plans_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cloud_hosting_faq_items" ADD CONSTRAINT "cloud_hosting_faq_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cloud_hosting"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_nav_items" ADD CONSTRAINT "docs_nav_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs_nav"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_nav" ADD CONSTRAINT "docs_nav_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_cloud_quick_toc" ADD CONSTRAINT "docs_pages_cloud_quick_toc_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_cloud_quick_blocks" ADD CONSTRAINT "docs_pages_cloud_quick_blocks_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_web_quick_toc" ADD CONSTRAINT "docs_pages_web_quick_toc_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "docs_pages_web_quick_blocks" ADD CONSTRAINT "docs_pages_web_quick_blocks_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "resources_links" ADD CONSTRAINT "resources_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "resources_articles_categories" ADD CONSTRAINT "resources_articles_categories_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "resources_articles_items" ADD CONSTRAINT "resources_articles_items_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "resources_articles_items" ADD CONSTRAINT "resources_articles_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "resources" ADD CONSTRAINT "resources_hero_image_src_id_media_id_fk" FOREIGN KEY ("hero_image_src_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "resources" ADD CONSTRAINT "resources_hero_backdrop_id_media_id_fk" FOREIGN KEY ("hero_backdrop_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "about_mission_paragraphs" ADD CONSTRAINT "about_mission_paragraphs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."about"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "about_principles_items" ADD CONSTRAINT "about_principles_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."about"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "about_story_milestones" ADD CONSTRAINT "about_story_milestones_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."about"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "about" ADD CONSTRAINT "about_hero_image_src_id_media_id_fk" FOREIGN KEY ("hero_image_src_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "contact_channels" ADD CONSTRAINT "contact_channels_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."contact"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "contact_form_topics" ADD CONSTRAINT "contact_form_topics_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."contact"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "contact_form_fields" ADD CONSTRAINT "contact_form_fields_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."contact"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "contact" ADD CONSTRAINT "contact_image_src_id_media_id_fk" FOREIGN KEY ("image_src_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "customers_sessions_order_idx" ON "customers_sessions" USING btree ("_order");
  CREATE INDEX "customers_sessions_parent_id_idx" ON "customers_sessions" USING btree ("_parent_id");
  CREATE INDEX "customers_updated_at_idx" ON "customers" USING btree ("updated_at");
  CREATE INDEX "customers_created_at_idx" ON "customers" USING btree ("created_at");
  CREATE UNIQUE INDEX "customers_email_idx" ON "customers" USING btree ("email");
  CREATE INDEX "organisations_stripe_customer_id_idx" ON "organisations" USING btree ("stripe_customer_id");
  CREATE INDEX "organisations_updated_at_idx" ON "organisations" USING btree ("updated_at");
  CREATE INDEX "organisations_created_at_idx" ON "organisations" USING btree ("created_at");
  CREATE INDEX "memberships_customer_idx" ON "memberships" USING btree ("customer_id");
  CREATE INDEX "memberships_organisation_idx" ON "memberships" USING btree ("organisation_id");
  CREATE INDEX "memberships_updated_at_idx" ON "memberships" USING btree ("updated_at");
  CREATE INDEX "memberships_created_at_idx" ON "memberships" USING btree ("created_at");
  CREATE UNIQUE INDEX "customer_organisation_idx" ON "memberships" USING btree ("customer_id","organisation_id");
  CREATE INDEX "contact_submissions_updated_at_idx" ON "contact_submissions" USING btree ("updated_at");
  CREATE INDEX "contact_submissions_created_at_idx" ON "contact_submissions" USING btree ("created_at");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE INDEX "users_sessions_order_idx" ON "users_sessions" USING btree ("_order");
  CREATE INDEX "users_sessions_parent_id_idx" ON "users_sessions" USING btree ("_parent_id");
  CREATE INDEX "users_updated_at_idx" ON "users" USING btree ("updated_at");
  CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");
  CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");
  CREATE INDEX "audit_log_action_idx" ON "audit_log" USING btree ("action");
  CREATE INDEX "audit_log_actor_type_idx" ON "audit_log" USING btree ("actor_type");
  CREATE INDEX "audit_log_actor_id_idx" ON "audit_log" USING btree ("actor_id");
  CREATE INDEX "audit_log_entity_idx" ON "audit_log" USING btree ("entity");
  CREATE INDEX "audit_log_entity_id_idx" ON "audit_log" USING btree ("entity_id");
  CREATE INDEX "audit_log_updated_at_idx" ON "audit_log" USING btree ("updated_at");
  CREATE INDEX "audit_log_created_at_idx" ON "audit_log" USING btree ("created_at");
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "payload_kv" USING btree ("key");
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_customers_id_idx" ON "payload_locked_documents_rels" USING btree ("customers_id");
  CREATE INDEX "payload_locked_documents_rels_organisations_id_idx" ON "payload_locked_documents_rels" USING btree ("organisations_id");
  CREATE INDEX "payload_locked_documents_rels_memberships_id_idx" ON "payload_locked_documents_rels" USING btree ("memberships_id");
  CREATE INDEX "payload_locked_documents_rels_contact_submissions_id_idx" ON "payload_locked_documents_rels" USING btree ("contact_submissions_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");
  CREATE INDEX "payload_locked_documents_rels_users_id_idx" ON "payload_locked_documents_rels" USING btree ("users_id");
  CREATE INDEX "payload_locked_documents_rels_audit_log_id_idx" ON "payload_locked_documents_rels" USING btree ("audit_log_id");
  CREATE INDEX "payload_preferences_key_idx" ON "payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_customers_id_idx" ON "payload_preferences_rels" USING btree ("customers_id");
  CREATE INDEX "payload_preferences_rels_users_id_idx" ON "payload_preferences_rels" USING btree ("users_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "payload_migrations" USING btree ("created_at");
  CREATE INDEX "site_settings_nav_order_idx" ON "site_settings_nav" USING btree ("_order");
  CREATE INDEX "site_settings_nav_parent_id_idx" ON "site_settings_nav" USING btree ("_parent_id");
  CREATE INDEX "site_settings_hosting_menu_items_order_idx" ON "site_settings_hosting_menu_items" USING btree ("_order");
  CREATE INDEX "site_settings_hosting_menu_items_parent_id_idx" ON "site_settings_hosting_menu_items" USING btree ("_parent_id");
  CREATE INDEX "site_settings_footer_columns_links_order_idx" ON "site_settings_footer_columns_links" USING btree ("_order");
  CREATE INDEX "site_settings_footer_columns_links_parent_id_idx" ON "site_settings_footer_columns_links" USING btree ("_parent_id");
  CREATE INDEX "site_settings_footer_columns_order_idx" ON "site_settings_footer_columns" USING btree ("_order");
  CREATE INDEX "site_settings_footer_columns_parent_id_idx" ON "site_settings_footer_columns" USING btree ("_parent_id");
  CREATE INDEX "site_settings_logo_idx" ON "site_settings" USING btree ("logo_id");
  CREATE INDEX "home_dashboard_services_order_idx" ON "home_dashboard_services" USING btree ("_order");
  CREATE INDEX "home_dashboard_services_parent_id_idx" ON "home_dashboard_services" USING btree ("_parent_id");
  CREATE INDEX "home_dashboard_log_order_idx" ON "home_dashboard_log" USING btree ("_order");
  CREATE INDEX "home_dashboard_log_parent_id_idx" ON "home_dashboard_log" USING btree ("_parent_id");
  CREATE INDEX "home_dashboard_website_stats_order_idx" ON "home_dashboard_website_stats" USING btree ("_order");
  CREATE INDEX "home_dashboard_website_stats_parent_id_idx" ON "home_dashboard_website_stats" USING btree ("_parent_id");
  CREATE INDEX "home_dashboard_website_tools_order_idx" ON "home_dashboard_website_tools" USING btree ("_order");
  CREATE INDEX "home_dashboard_website_tools_parent_id_idx" ON "home_dashboard_website_tools" USING btree ("_parent_id");
  CREATE INDEX "home_stack_items_order_idx" ON "home_stack_items" USING btree ("_order");
  CREATE INDEX "home_stack_items_parent_id_idx" ON "home_stack_items" USING btree ("_parent_id");
  CREATE INDEX "home_products_web_features_order_idx" ON "home_products_web_features" USING btree ("_order");
  CREATE INDEX "home_products_web_features_parent_id_idx" ON "home_products_web_features" USING btree ("_parent_id");
  CREATE INDEX "home_products_web_chips_order_idx" ON "home_products_web_chips" USING btree ("_order");
  CREATE INDEX "home_products_web_chips_parent_id_idx" ON "home_products_web_chips" USING btree ("_parent_id");
  CREATE INDEX "home_products_cloud_features_order_idx" ON "home_products_cloud_features" USING btree ("_order");
  CREATE INDEX "home_products_cloud_features_parent_id_idx" ON "home_products_cloud_features" USING btree ("_parent_id");
  CREATE INDEX "home_compare_rows_order_idx" ON "home_compare_rows" USING btree ("_order");
  CREATE INDEX "home_compare_rows_parent_id_idx" ON "home_compare_rows" USING btree ("_parent_id");
  CREATE INDEX "home_customers_items_order_idx" ON "home_customers_items" USING btree ("_order");
  CREATE INDEX "home_customers_items_parent_id_idx" ON "home_customers_items" USING btree ("_parent_id");
  CREATE INDEX "home_deploy_steps_log_order_idx" ON "home_deploy_steps_log" USING btree ("_order");
  CREATE INDEX "home_deploy_steps_log_parent_id_idx" ON "home_deploy_steps_log" USING btree ("_parent_id");
  CREATE INDEX "home_deploy_steps_order_idx" ON "home_deploy_steps" USING btree ("_order");
  CREATE INDEX "home_deploy_steps_parent_id_idx" ON "home_deploy_steps" USING btree ("_parent_id");
  CREATE INDEX "home_ai_features_order_idx" ON "home_ai_features" USING btree ("_order");
  CREATE INDEX "home_ai_features_parent_id_idx" ON "home_ai_features" USING btree ("_parent_id");
  CREATE INDEX "home_infrastructure_items_order_idx" ON "home_infrastructure_items" USING btree ("_order");
  CREATE INDEX "home_infrastructure_items_parent_id_idx" ON "home_infrastructure_items" USING btree ("_parent_id");
  CREATE INDEX "home_pricing_tabs_plans_features_order_idx" ON "home_pricing_tabs_plans_features" USING btree ("_order");
  CREATE INDEX "home_pricing_tabs_plans_features_parent_id_idx" ON "home_pricing_tabs_plans_features" USING btree ("_parent_id");
  CREATE INDEX "home_pricing_tabs_plans_order_idx" ON "home_pricing_tabs_plans" USING btree ("_order");
  CREATE INDEX "home_pricing_tabs_plans_parent_id_idx" ON "home_pricing_tabs_plans" USING btree ("_parent_id");
  CREATE INDEX "home_pricing_tabs_order_idx" ON "home_pricing_tabs" USING btree ("_order");
  CREATE INDEX "home_pricing_tabs_parent_id_idx" ON "home_pricing_tabs" USING btree ("_parent_id");
  CREATE INDEX "home_faq_items_order_idx" ON "home_faq_items" USING btree ("_order");
  CREATE INDEX "home_faq_items_parent_id_idx" ON "home_faq_items" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_hero_panel_stats_order_idx" ON "web_hosting_hero_panel_stats" USING btree ("_order");
  CREATE INDEX "web_hosting_hero_panel_stats_parent_id_idx" ON "web_hosting_hero_panel_stats" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_hero_panel_tools_order_idx" ON "web_hosting_hero_panel_tools" USING btree ("_order");
  CREATE INDEX "web_hosting_hero_panel_tools_parent_id_idx" ON "web_hosting_hero_panel_tools" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_plans_billing_order_idx" ON "web_hosting_plans_billing" USING btree ("_order");
  CREATE INDEX "web_hosting_plans_billing_parent_id_idx" ON "web_hosting_plans_billing" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_plans_items_features_order_idx" ON "web_hosting_plans_items_features" USING btree ("_order");
  CREATE INDEX "web_hosting_plans_items_features_parent_id_idx" ON "web_hosting_plans_items_features" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_plans_items_order_idx" ON "web_hosting_plans_items" USING btree ("_order");
  CREATE INDEX "web_hosting_plans_items_parent_id_idx" ON "web_hosting_plans_items" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_performance_items_order_idx" ON "web_hosting_performance_items" USING btree ("_order");
  CREATE INDEX "web_hosting_performance_items_parent_id_idx" ON "web_hosting_performance_items" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_wordpress_rows_order_idx" ON "web_hosting_wordpress_rows" USING btree ("_order");
  CREATE INDEX "web_hosting_wordpress_rows_parent_id_idx" ON "web_hosting_wordpress_rows" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_email_mailboxes_order_idx" ON "web_hosting_email_mailboxes" USING btree ("_order");
  CREATE INDEX "web_hosting_email_mailboxes_parent_id_idx" ON "web_hosting_email_mailboxes" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_management_items_order_idx" ON "web_hosting_management_items" USING btree ("_order");
  CREATE INDEX "web_hosting_management_items_parent_id_idx" ON "web_hosting_management_items" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_migration_steps_order_idx" ON "web_hosting_migration_steps" USING btree ("_order");
  CREATE INDEX "web_hosting_migration_steps_parent_id_idx" ON "web_hosting_migration_steps" USING btree ("_parent_id");
  CREATE INDEX "web_hosting_faq_items_order_idx" ON "web_hosting_faq_items" USING btree ("_order");
  CREATE INDEX "web_hosting_faq_items_parent_id_idx" ON "web_hosting_faq_items" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_canvas_tabs_order_idx" ON "cloud_hosting_canvas_tabs" USING btree ("_order");
  CREATE INDEX "cloud_hosting_canvas_tabs_parent_id_idx" ON "cloud_hosting_canvas_tabs" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_canvas_panel_tabs_order_idx" ON "cloud_hosting_canvas_panel_tabs" USING btree ("_order");
  CREATE INDEX "cloud_hosting_canvas_panel_tabs_parent_id_idx" ON "cloud_hosting_canvas_panel_tabs" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_canvas_services_order_idx" ON "cloud_hosting_canvas_services" USING btree ("_order");
  CREATE INDEX "cloud_hosting_canvas_services_parent_id_idx" ON "cloud_hosting_canvas_services" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_github_commits_order_idx" ON "cloud_hosting_github_commits" USING btree ("_order");
  CREATE INDEX "cloud_hosting_github_commits_parent_id_idx" ON "cloud_hosting_github_commits" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_languages_items_order_idx" ON "cloud_hosting_languages_items" USING btree ("_order");
  CREATE INDEX "cloud_hosting_languages_items_parent_id_idx" ON "cloud_hosting_languages_items" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_infrastructure_items_extra_chips_order_idx" ON "cloud_hosting_infrastructure_items_extra_chips" USING btree ("_order");
  CREATE INDEX "cloud_hosting_infrastructure_items_extra_chips_parent_id_idx" ON "cloud_hosting_infrastructure_items_extra_chips" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_infrastructure_items_order_idx" ON "cloud_hosting_infrastructure_items" USING btree ("_order");
  CREATE INDEX "cloud_hosting_infrastructure_items_parent_id_idx" ON "cloud_hosting_infrastructure_items" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_pricing_plans_features_order_idx" ON "cloud_hosting_pricing_plans_features" USING btree ("_order");
  CREATE INDEX "cloud_hosting_pricing_plans_features_parent_id_idx" ON "cloud_hosting_pricing_plans_features" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_pricing_plans_order_idx" ON "cloud_hosting_pricing_plans" USING btree ("_order");
  CREATE INDEX "cloud_hosting_pricing_plans_parent_id_idx" ON "cloud_hosting_pricing_plans" USING btree ("_parent_id");
  CREATE INDEX "cloud_hosting_faq_items_order_idx" ON "cloud_hosting_faq_items" USING btree ("_order");
  CREATE INDEX "cloud_hosting_faq_items_parent_id_idx" ON "cloud_hosting_faq_items" USING btree ("_parent_id");
  CREATE INDEX "docs_nav_items_order_idx" ON "docs_nav_items" USING btree ("_order");
  CREATE INDEX "docs_nav_items_parent_id_idx" ON "docs_nav_items" USING btree ("_parent_id");
  CREATE INDEX "docs_nav_order_idx" ON "docs_nav" USING btree ("_order");
  CREATE INDEX "docs_nav_parent_id_idx" ON "docs_nav" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_cloud_quick_toc_order_idx" ON "docs_pages_cloud_quick_toc" USING btree ("_order");
  CREATE INDEX "docs_pages_cloud_quick_toc_parent_id_idx" ON "docs_pages_cloud_quick_toc" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_cloud_quick_blocks_order_idx" ON "docs_pages_cloud_quick_blocks" USING btree ("_order");
  CREATE INDEX "docs_pages_cloud_quick_blocks_parent_id_idx" ON "docs_pages_cloud_quick_blocks" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_web_quick_toc_order_idx" ON "docs_pages_web_quick_toc" USING btree ("_order");
  CREATE INDEX "docs_pages_web_quick_toc_parent_id_idx" ON "docs_pages_web_quick_toc" USING btree ("_parent_id");
  CREATE INDEX "docs_pages_web_quick_blocks_order_idx" ON "docs_pages_web_quick_blocks" USING btree ("_order");
  CREATE INDEX "docs_pages_web_quick_blocks_parent_id_idx" ON "docs_pages_web_quick_blocks" USING btree ("_parent_id");
  CREATE INDEX "resources_links_order_idx" ON "resources_links" USING btree ("_order");
  CREATE INDEX "resources_links_parent_id_idx" ON "resources_links" USING btree ("_parent_id");
  CREATE INDEX "resources_articles_categories_order_idx" ON "resources_articles_categories" USING btree ("_order");
  CREATE INDEX "resources_articles_categories_parent_id_idx" ON "resources_articles_categories" USING btree ("_parent_id");
  CREATE INDEX "resources_articles_items_order_idx" ON "resources_articles_items" USING btree ("_order");
  CREATE INDEX "resources_articles_items_parent_id_idx" ON "resources_articles_items" USING btree ("_parent_id");
  CREATE INDEX "resources_articles_items_image_idx" ON "resources_articles_items" USING btree ("image_id");
  CREATE INDEX "resources_hero_image_hero_image_src_idx" ON "resources" USING btree ("hero_image_src_id");
  CREATE INDEX "resources_hero_hero_backdrop_idx" ON "resources" USING btree ("hero_backdrop_id");
  CREATE INDEX "about_mission_paragraphs_order_idx" ON "about_mission_paragraphs" USING btree ("_order");
  CREATE INDEX "about_mission_paragraphs_parent_id_idx" ON "about_mission_paragraphs" USING btree ("_parent_id");
  CREATE INDEX "about_principles_items_order_idx" ON "about_principles_items" USING btree ("_order");
  CREATE INDEX "about_principles_items_parent_id_idx" ON "about_principles_items" USING btree ("_parent_id");
  CREATE INDEX "about_story_milestones_order_idx" ON "about_story_milestones" USING btree ("_order");
  CREATE INDEX "about_story_milestones_parent_id_idx" ON "about_story_milestones" USING btree ("_parent_id");
  CREATE INDEX "about_hero_image_hero_image_src_idx" ON "about" USING btree ("hero_image_src_id");
  CREATE INDEX "contact_channels_order_idx" ON "contact_channels" USING btree ("_order");
  CREATE INDEX "contact_channels_parent_id_idx" ON "contact_channels" USING btree ("_parent_id");
  CREATE INDEX "contact_form_topics_order_idx" ON "contact_form_topics" USING btree ("_order");
  CREATE INDEX "contact_form_topics_parent_id_idx" ON "contact_form_topics" USING btree ("_parent_id");
  CREATE INDEX "contact_form_fields_order_idx" ON "contact_form_fields" USING btree ("_order");
  CREATE INDEX "contact_form_fields_parent_id_idx" ON "contact_form_fields" USING btree ("_parent_id");
  CREATE INDEX "contact_image_image_src_idx" ON "contact" USING btree ("image_src_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "customers_sessions" CASCADE;
  DROP TABLE "customers" CASCADE;
  DROP TABLE "organisations" CASCADE;
  DROP TABLE "memberships" CASCADE;
  DROP TABLE "contact_submissions" CASCADE;
  DROP TABLE "media" CASCADE;
  DROP TABLE "users_sessions" CASCADE;
  DROP TABLE "users" CASCADE;
  DROP TABLE "audit_log" CASCADE;
  DROP TABLE "payload_kv" CASCADE;
  DROP TABLE "payload_locked_documents" CASCADE;
  DROP TABLE "payload_locked_documents_rels" CASCADE;
  DROP TABLE "payload_preferences" CASCADE;
  DROP TABLE "payload_preferences_rels" CASCADE;
  DROP TABLE "payload_migrations" CASCADE;
  DROP TABLE "site_settings_nav" CASCADE;
  DROP TABLE "site_settings_hosting_menu_items" CASCADE;
  DROP TABLE "site_settings_footer_columns_links" CASCADE;
  DROP TABLE "site_settings_footer_columns" CASCADE;
  DROP TABLE "site_settings" CASCADE;
  DROP TABLE "home_dashboard_services" CASCADE;
  DROP TABLE "home_dashboard_log" CASCADE;
  DROP TABLE "home_dashboard_website_stats" CASCADE;
  DROP TABLE "home_dashboard_website_tools" CASCADE;
  DROP TABLE "home_stack_items" CASCADE;
  DROP TABLE "home_products_web_features" CASCADE;
  DROP TABLE "home_products_web_chips" CASCADE;
  DROP TABLE "home_products_cloud_features" CASCADE;
  DROP TABLE "home_compare_rows" CASCADE;
  DROP TABLE "home_customers_items" CASCADE;
  DROP TABLE "home_deploy_steps_log" CASCADE;
  DROP TABLE "home_deploy_steps" CASCADE;
  DROP TABLE "home_ai_features" CASCADE;
  DROP TABLE "home_infrastructure_items" CASCADE;
  DROP TABLE "home_pricing_tabs_plans_features" CASCADE;
  DROP TABLE "home_pricing_tabs_plans" CASCADE;
  DROP TABLE "home_pricing_tabs" CASCADE;
  DROP TABLE "home_faq_items" CASCADE;
  DROP TABLE "home" CASCADE;
  DROP TABLE "web_hosting_hero_panel_stats" CASCADE;
  DROP TABLE "web_hosting_hero_panel_tools" CASCADE;
  DROP TABLE "web_hosting_plans_billing" CASCADE;
  DROP TABLE "web_hosting_plans_items_features" CASCADE;
  DROP TABLE "web_hosting_plans_items" CASCADE;
  DROP TABLE "web_hosting_performance_items" CASCADE;
  DROP TABLE "web_hosting_wordpress_rows" CASCADE;
  DROP TABLE "web_hosting_email_mailboxes" CASCADE;
  DROP TABLE "web_hosting_management_items" CASCADE;
  DROP TABLE "web_hosting_migration_steps" CASCADE;
  DROP TABLE "web_hosting_faq_items" CASCADE;
  DROP TABLE "web_hosting" CASCADE;
  DROP TABLE "cloud_hosting_canvas_tabs" CASCADE;
  DROP TABLE "cloud_hosting_canvas_panel_tabs" CASCADE;
  DROP TABLE "cloud_hosting_canvas_services" CASCADE;
  DROP TABLE "cloud_hosting_github_commits" CASCADE;
  DROP TABLE "cloud_hosting_languages_items" CASCADE;
  DROP TABLE "cloud_hosting_infrastructure_items_extra_chips" CASCADE;
  DROP TABLE "cloud_hosting_infrastructure_items" CASCADE;
  DROP TABLE "cloud_hosting_pricing_plans_features" CASCADE;
  DROP TABLE "cloud_hosting_pricing_plans" CASCADE;
  DROP TABLE "cloud_hosting_faq_items" CASCADE;
  DROP TABLE "cloud_hosting" CASCADE;
  DROP TABLE "docs_nav_items" CASCADE;
  DROP TABLE "docs_nav" CASCADE;
  DROP TABLE "docs_pages_cloud_quick_toc" CASCADE;
  DROP TABLE "docs_pages_cloud_quick_blocks" CASCADE;
  DROP TABLE "docs_pages_web_quick_toc" CASCADE;
  DROP TABLE "docs_pages_web_quick_blocks" CASCADE;
  DROP TABLE "docs" CASCADE;
  DROP TABLE "resources_links" CASCADE;
  DROP TABLE "resources_articles_categories" CASCADE;
  DROP TABLE "resources_articles_items" CASCADE;
  DROP TABLE "resources" CASCADE;
  DROP TABLE "about_mission_paragraphs" CASCADE;
  DROP TABLE "about_principles_items" CASCADE;
  DROP TABLE "about_story_milestones" CASCADE;
  DROP TABLE "about" CASCADE;
  DROP TABLE "contact_channels" CASCADE;
  DROP TABLE "contact_form_topics" CASCADE;
  DROP TABLE "contact_form_fields" CASCADE;
  DROP TABLE "contact" CASCADE;
  DROP TYPE "public"."enum_memberships_role";
  DROP TYPE "public"."enum_users_role";
  DROP TYPE "public"."enum_audit_log_actor_type";
  DROP TYPE "public"."enum_site_settings_hosting_menu_items_icon";
  DROP TYPE "public"."enum_home_dashboard_website_tools_icon";
  DROP TYPE "public"."enum_home_customers_items_icon";
  DROP TYPE "public"."enum_home_deploy_steps_log_tone";
  DROP TYPE "public"."enum_home_infrastructure_items_icon";
  DROP TYPE "public"."enum_web_hosting_hero_panel_tools_icon";
  DROP TYPE "public"."enum_web_hosting_performance_items_icon";
  DROP TYPE "public"."enum_web_hosting_wordpress_rows_tone";
  DROP TYPE "public"."enum_web_hosting_management_items_icon";
  DROP TYPE "public"."enum_cloud_hosting_infrastructure_items_icon";
  DROP TYPE "public"."enum_cloud_hosting_infrastructure_items_extra_kind";
  DROP TYPE "public"."enum_cloud_hosting_github_icon";
  DROP TYPE "public"."enum_cloud_hosting_languages_icon";
  DROP TYPE "public"."enum_docs_pages_cloud_quick_blocks_type";
  DROP TYPE "public"."enum_docs_pages_web_quick_blocks_type";
  DROP TYPE "public"."enum_resources_links_icon";
  DROP TYPE "public"."enum_resources_articles_items_category";
  DROP TYPE "public"."enum_about_principles_items_icon";
  DROP TYPE "public"."enum_contact_channels_icon";
  DROP TYPE "public"."enum_contact_form_fields_type";
  DROP TYPE "public"."enum_contact_office_icon";`)
}
