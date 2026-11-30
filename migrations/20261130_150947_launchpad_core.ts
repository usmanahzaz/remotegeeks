import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_launchpad_apps_status" AS ENUM('created', 'building', 'deploying', 'live', 'failed', 'stopped', 'suspended');
  CREATE TYPE "public"."enum_launchpad_apps_source_kind" AS ENUM('github', 'image');
  CREATE TYPE "public"."enum_launchpad_apps_build_build_pack" AS ENUM('nixpacks', 'dockerfile', 'static');
  CREATE TYPE "public"."enum_launchpad_deployments_status" AS ENUM('queued', 'building', 'deploying', 'live', 'failed', 'cancelled', 'superseded');
  CREATE TYPE "public"."enum_launchpad_deployments_kind" AS ENUM('production', 'preview');
  CREATE TYPE "public"."enum_launchpad_deployments_trigger" AS ENUM('user', 'push', 'ai', 'api', 'rollback');
  CREATE TYPE "public"."enum_launchpad_env_vars_source" AS ENUM('user', 'database', 'system');
  CREATE TYPE "public"."enum_launchpad_databases_engine" AS ENUM('postgresql', 'mysql', 'redis');
  CREATE TYPE "public"."enum_launchpad_databases_status" AS ENUM('creating', 'running', 'stopped', 'failed', 'suspended');
  CREATE TYPE "public"."enum_launchpad_app_domains_dns_status" AS ENUM('pending', 'ok', 'wrong');
  CREATE TYPE "public"."enum_launchpad_app_domains_ssl_status" AS ENUM('pending', 'active', 'error');
  CREATE TYPE "public"."enum_launchpad_github_installations_repository_selection" AS ENUM('all', 'selected');
  CREATE TABLE "launchpad_projects" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"provider_ref" varchar,
  	"created_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "launchpad_apps" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"project_id" integer NOT NULL,
  	"name" varchar NOT NULL,
  	"ref" varchar NOT NULL,
  	"status" "enum_launchpad_apps_status" DEFAULT 'created' NOT NULL,
  	"source_kind" "enum_launchpad_apps_source_kind" DEFAULT 'github',
  	"source_repo" varchar,
  	"source_branch" varchar,
  	"source_installation_id" integer,
  	"source_image" varchar,
  	"build_framework" varchar,
  	"build_build_pack" "enum_launchpad_apps_build_build_pack" DEFAULT 'nixpacks',
  	"build_package_manager" varchar,
  	"build_runtime_version" varchar,
  	"build_install_command" varchar,
  	"build_build_command" varchar,
  	"build_start_command" varchar,
  	"build_root_directory" varchar DEFAULT '/',
  	"build_dockerfile_path" varchar,
  	"build_publish_directory" varchar,
  	"build_detected" jsonb,
  	"network_port" numeric DEFAULT 3000,
  	"network_health_check_path" varchar DEFAULT '/',
  	"network_default_host" varchar,
  	"auto_deploy" boolean DEFAULT true,
  	"previews" boolean DEFAULT false,
  	"limits_cpus" numeric,
  	"limits_memory_mb" numeric,
  	"provider_ref" varchar,
  	"server_ref" varchar,
  	"current_deployment_id" integer,
  	"last_deployed_at" timestamp(3) with time zone,
  	"suspended_reason" varchar,
  	"created_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "launchpad_deployments" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"app_id" integer NOT NULL,
  	"status" "enum_launchpad_deployments_status" DEFAULT 'queued' NOT NULL,
  	"kind" "enum_launchpad_deployments_kind" DEFAULT 'production',
  	"trigger" "enum_launchpad_deployments_trigger" DEFAULT 'user',
  	"branch" varchar,
  	"commit_sha" varchar,
  	"pr_number" numeric,
  	"commit_message" varchar,
  	"commit_author" varchar,
  	"triggered_by_id" integer,
  	"rollback_of_id" integer,
  	"provider_ref" varchar,
  	"started_at" timestamp(3) with time zone,
  	"finished_at" timestamp(3) with time zone,
  	"duration_sec" numeric,
  	"error_summary" varchar,
  	"error_hint" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "launchpad_env_vars" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"app_id" integer NOT NULL,
  	"key" varchar NOT NULL,
  	"value_encrypted" varchar,
  	"is_build_time" boolean DEFAULT false,
  	"source" "enum_launchpad_env_vars_source" DEFAULT 'user',
  	"updated_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "launchpad_databases" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"project_id" integer NOT NULL,
  	"name" varchar NOT NULL,
  	"engine" "enum_launchpad_databases_engine" NOT NULL,
  	"status" "enum_launchpad_databases_status" DEFAULT 'creating',
  	"connection_encrypted" varchar,
  	"provider_ref" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "launchpad_databases_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"launchpad_apps_id" integer
  );
  
  CREATE TABLE "launchpad_app_domains" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"app_id" integer NOT NULL,
  	"hostname" varchar NOT NULL,
  	"domain_id" integer,
  	"verify_token" varchar,
  	"dns_status" "enum_launchpad_app_domains_dns_status" DEFAULT 'pending',
  	"ssl_status" "enum_launchpad_app_domains_ssl_status" DEFAULT 'pending',
  	"verified_at" timestamp(3) with time zone,
  	"last_checked_at" timestamp(3) with time zone,
  	"last_check" jsonb,
  	"disabled_reason" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "launchpad_github_installations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"organisation_id" integer NOT NULL,
  	"installation_id" varchar NOT NULL,
  	"account_login" varchar NOT NULL,
  	"account_type" varchar,
  	"repository_selection" "enum_launchpad_github_installations_repository_selection" DEFAULT 'selected',
  	"mock" boolean DEFAULT false,
  	"suspended_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_projects_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_apps_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_deployments_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_env_vars_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_databases_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_app_domains_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "launchpad_github_installations_id" integer;
  ALTER TABLE "launchpad_projects" ADD CONSTRAINT "launchpad_projects_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_projects" ADD CONSTRAINT "launchpad_projects_created_by_id_customers_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_apps" ADD CONSTRAINT "launchpad_apps_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_apps" ADD CONSTRAINT "launchpad_apps_project_id_launchpad_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."launchpad_projects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_apps" ADD CONSTRAINT "launchpad_apps_created_by_id_customers_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_apps" ADD CONSTRAINT "launchpad_apps_source_installation_id_launchpad_git_6a238e82_fk" FOREIGN KEY ("source_installation_id") REFERENCES "public"."launchpad_github_installations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_apps" ADD CONSTRAINT "launchpad_apps_current_deployment_id_launchpad_depl_be6f721a_fk" FOREIGN KEY ("current_deployment_id") REFERENCES "public"."launchpad_deployments"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_deployments" ADD CONSTRAINT "launchpad_deployments_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_deployments" ADD CONSTRAINT "launchpad_deployments_app_id_launchpad_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_deployments" ADD CONSTRAINT "launchpad_deployments_triggered_by_id_customers_id_fk" FOREIGN KEY ("triggered_by_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_deployments" ADD CONSTRAINT "launchpad_deployments_rollback_of_id_launchpad_depl_3879c2bb_fk" FOREIGN KEY ("rollback_of_id") REFERENCES "public"."launchpad_deployments"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_env_vars" ADD CONSTRAINT "launchpad_env_vars_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_env_vars" ADD CONSTRAINT "launchpad_env_vars_app_id_launchpad_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_env_vars" ADD CONSTRAINT "launchpad_env_vars_updated_by_id_customers_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_databases" ADD CONSTRAINT "launchpad_databases_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_databases" ADD CONSTRAINT "launchpad_databases_project_id_launchpad_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."launchpad_projects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_databases_rels" ADD CONSTRAINT "launchpad_databases_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."launchpad_databases"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_databases_rels" ADD CONSTRAINT "launchpad_databases_rels_launchpad_apps_fk" FOREIGN KEY ("launchpad_apps_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "launchpad_app_domains" ADD CONSTRAINT "launchpad_app_domains_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_app_domains" ADD CONSTRAINT "launchpad_app_domains_app_id_launchpad_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_app_domains" ADD CONSTRAINT "launchpad_app_domains_domain_id_domains_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."domains"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "launchpad_github_installations" ADD CONSTRAINT "launchpad_github_installations_organisation_id_orga_c7ee285a_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "launchpad_projects_organisation_idx" ON "launchpad_projects" USING btree ("organisation_id");
  CREATE INDEX "launchpad_projects_slug_idx" ON "launchpad_projects" USING btree ("slug");
  CREATE INDEX "launchpad_projects_provider_ref_idx" ON "launchpad_projects" USING btree ("provider_ref");
  CREATE INDEX "launchpad_projects_created_by_idx" ON "launchpad_projects" USING btree ("created_by_id");
  CREATE INDEX "launchpad_projects_updated_at_idx" ON "launchpad_projects" USING btree ("updated_at");
  CREATE INDEX "launchpad_projects_created_at_idx" ON "launchpad_projects" USING btree ("created_at");
  CREATE INDEX "launchpad_apps_organisation_idx" ON "launchpad_apps" USING btree ("organisation_id");
  CREATE INDEX "launchpad_apps_project_idx" ON "launchpad_apps" USING btree ("project_id");
  CREATE UNIQUE INDEX "launchpad_apps_ref_idx" ON "launchpad_apps" USING btree ("ref");
  CREATE INDEX "launchpad_apps_status_idx" ON "launchpad_apps" USING btree ("status");
  CREATE INDEX "launchpad_apps_source_source_installation_idx" ON "launchpad_apps" USING btree ("source_installation_id");
  CREATE INDEX "launchpad_apps_provider_ref_idx" ON "launchpad_apps" USING btree ("provider_ref");
  CREATE INDEX "launchpad_apps_current_deployment_idx" ON "launchpad_apps" USING btree ("current_deployment_id");
  CREATE INDEX "launchpad_apps_created_by_idx" ON "launchpad_apps" USING btree ("created_by_id");
  CREATE INDEX "launchpad_apps_updated_at_idx" ON "launchpad_apps" USING btree ("updated_at");
  CREATE INDEX "launchpad_apps_created_at_idx" ON "launchpad_apps" USING btree ("created_at");
  CREATE INDEX "launchpad_deployments_organisation_idx" ON "launchpad_deployments" USING btree ("organisation_id");
  CREATE INDEX "launchpad_deployments_app_idx" ON "launchpad_deployments" USING btree ("app_id");
  CREATE INDEX "launchpad_deployments_status_idx" ON "launchpad_deployments" USING btree ("status");
  CREATE INDEX "launchpad_deployments_triggered_by_idx" ON "launchpad_deployments" USING btree ("triggered_by_id");
  CREATE INDEX "launchpad_deployments_rollback_of_idx" ON "launchpad_deployments" USING btree ("rollback_of_id");
  CREATE INDEX "launchpad_deployments_provider_ref_idx" ON "launchpad_deployments" USING btree ("provider_ref");
  CREATE INDEX "launchpad_deployments_updated_at_idx" ON "launchpad_deployments" USING btree ("updated_at");
  CREATE INDEX "launchpad_deployments_created_at_idx" ON "launchpad_deployments" USING btree ("created_at");
  CREATE INDEX "launchpad_env_vars_organisation_idx" ON "launchpad_env_vars" USING btree ("organisation_id");
  CREATE INDEX "launchpad_env_vars_app_idx" ON "launchpad_env_vars" USING btree ("app_id");
  CREATE INDEX "launchpad_env_vars_key_idx" ON "launchpad_env_vars" USING btree ("key");
  CREATE INDEX "launchpad_env_vars_updated_by_idx" ON "launchpad_env_vars" USING btree ("updated_by_id");
  CREATE INDEX "launchpad_env_vars_updated_at_idx" ON "launchpad_env_vars" USING btree ("updated_at");
  CREATE INDEX "launchpad_env_vars_created_at_idx" ON "launchpad_env_vars" USING btree ("created_at");
  CREATE INDEX "launchpad_databases_organisation_idx" ON "launchpad_databases" USING btree ("organisation_id");
  CREATE INDEX "launchpad_databases_project_idx" ON "launchpad_databases" USING btree ("project_id");
  CREATE INDEX "launchpad_databases_provider_ref_idx" ON "launchpad_databases" USING btree ("provider_ref");
  CREATE INDEX "launchpad_databases_updated_at_idx" ON "launchpad_databases" USING btree ("updated_at");
  CREATE INDEX "launchpad_databases_created_at_idx" ON "launchpad_databases" USING btree ("created_at");
  CREATE INDEX "launchpad_databases_rels_order_idx" ON "launchpad_databases_rels" USING btree ("order");
  CREATE INDEX "launchpad_databases_rels_parent_idx" ON "launchpad_databases_rels" USING btree ("parent_id");
  CREATE INDEX "launchpad_databases_rels_path_idx" ON "launchpad_databases_rels" USING btree ("path");
  CREATE INDEX "launchpad_databases_rels_launchpad_apps_id_idx" ON "launchpad_databases_rels" USING btree ("launchpad_apps_id");
  CREATE INDEX "launchpad_app_domains_organisation_idx" ON "launchpad_app_domains" USING btree ("organisation_id");
  CREATE INDEX "launchpad_app_domains_app_idx" ON "launchpad_app_domains" USING btree ("app_id");
  CREATE UNIQUE INDEX "launchpad_app_domains_hostname_idx" ON "launchpad_app_domains" USING btree ("hostname");
  CREATE INDEX "launchpad_app_domains_domain_idx" ON "launchpad_app_domains" USING btree ("domain_id");
  CREATE INDEX "launchpad_app_domains_updated_at_idx" ON "launchpad_app_domains" USING btree ("updated_at");
  CREATE INDEX "launchpad_app_domains_created_at_idx" ON "launchpad_app_domains" USING btree ("created_at");
  CREATE INDEX "launchpad_github_installations_organisation_idx" ON "launchpad_github_installations" USING btree ("organisation_id");
  CREATE INDEX "launchpad_github_installations_installation_id_idx" ON "launchpad_github_installations" USING btree ("installation_id");
  CREATE INDEX "launchpad_github_installations_updated_at_idx" ON "launchpad_github_installations" USING btree ("updated_at");
  CREATE INDEX "launchpad_github_installations_created_at_idx" ON "launchpad_github_installations" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_projects_fk" FOREIGN KEY ("launchpad_projects_id") REFERENCES "public"."launchpad_projects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_apps_fk" FOREIGN KEY ("launchpad_apps_id") REFERENCES "public"."launchpad_apps"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_deployments_fk" FOREIGN KEY ("launchpad_deployments_id") REFERENCES "public"."launchpad_deployments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_env_vars_fk" FOREIGN KEY ("launchpad_env_vars_id") REFERENCES "public"."launchpad_env_vars"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_databases_fk" FOREIGN KEY ("launchpad_databases_id") REFERENCES "public"."launchpad_databases"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_app_domains_fk" FOREIGN KEY ("launchpad_app_domains_id") REFERENCES "public"."launchpad_app_domains"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_launchpad_github_installati_fk" FOREIGN KEY ("launchpad_github_installations_id") REFERENCES "public"."launchpad_github_installations"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_launchpad_projects_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_projects_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_apps_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_apps_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_deployments_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_deployments_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_env_vars_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_env_vars_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_databases_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_databases_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_app_domains_id_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_app_domains_id");
  CREATE INDEX "payload_locked_documents_rels_launchpad_github_installat_idx" ON "payload_locked_documents_rels" USING btree ("launchpad_github_installations_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "launchpad_projects" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_apps" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_deployments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_env_vars" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_databases" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_databases_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_app_domains" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "launchpad_github_installations" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "launchpad_projects" CASCADE;
  DROP TABLE "launchpad_apps" CASCADE;
  DROP TABLE "launchpad_deployments" CASCADE;
  DROP TABLE "launchpad_env_vars" CASCADE;
  DROP TABLE "launchpad_databases" CASCADE;
  DROP TABLE "launchpad_databases_rels" CASCADE;
  DROP TABLE "launchpad_app_domains" CASCADE;
  DROP TABLE "launchpad_github_installations" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_projects_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_apps_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_deployments_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_env_vars_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_databases_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_app_domains_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_launchpad_github_installati_fk";
  
  DROP INDEX "payload_locked_documents_rels_launchpad_projects_id_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_apps_id_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_deployments_id_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_env_vars_id_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_databases_id_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_app_domains_id_idx";
  DROP INDEX "payload_locked_documents_rels_launchpad_github_installat_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_projects_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_apps_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_deployments_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_env_vars_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_databases_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_app_domains_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "launchpad_github_installations_id";
  DROP TYPE "public"."enum_launchpad_apps_status";
  DROP TYPE "public"."enum_launchpad_apps_source_kind";
  DROP TYPE "public"."enum_launchpad_apps_build_build_pack";
  DROP TYPE "public"."enum_launchpad_deployments_status";
  DROP TYPE "public"."enum_launchpad_deployments_kind";
  DROP TYPE "public"."enum_launchpad_deployments_trigger";
  DROP TYPE "public"."enum_launchpad_env_vars_source";
  DROP TYPE "public"."enum_launchpad_databases_engine";
  DROP TYPE "public"."enum_launchpad_databases_status";
  DROP TYPE "public"."enum_launchpad_app_domains_dns_status";
  DROP TYPE "public"."enum_launchpad_app_domains_ssl_status";
  DROP TYPE "public"."enum_launchpad_github_installations_repository_selection";`)
}
