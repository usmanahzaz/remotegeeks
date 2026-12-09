import * as migration_20261121_012154_initial from './20261121_012154_initial';
import * as migration_20261121_095904_remove_page_plan_lists from './20261121_095904_remove_page_plan_lists';
import * as migration_20261121_095911_billing from './20261121_095911_billing';
import * as migration_20261127_082401_coming_soon from './20261127_082401_coming_soon';
import * as migration_20261127_233027_service_products from './20261127_233027_service_products';
import * as migration_20261127_233802_pricing from './20261127_233802_pricing';
import * as migration_20261127_235430_orders_suppliers from './20261127_235430_orders_suppliers';
import * as migration_20261128_003011_email from './20261128_003011_email';
import * as migration_20261128_004048_premium_email from './20261128_004048_premium_email';
import * as migration_20261128_005657_renewals_refunds from './20261128_005657_renewals_refunds';
import * as migration_20261128_010925_cloudflare from './20261128_010925_cloudflare';
import * as migration_20261128_011815_support from './20261128_011815_support';
import * as migration_20261128_083222_staff_tools from './20261128_083222_staff_tools';
import * as migration_20261129_111058_email_setup from './20261129_111058_email_setup';
import * as migration_20261129_214600_google_workspace from './20261129_214600_google_workspace';
import * as migration_20261129_232922_pricing_cost_lock from './20261129_232922_pricing_cost_lock';
import * as migration_20261130_002034_plan_intro_offer from './20261130_002034_plan_intro_offer';
import * as migration_20261130_145330_launchpad_page from './20261130_145330_launchpad_page';
import * as migration_20261130_150947_launchpad_core from './20261130_150947_launchpad_core';
import * as migration_20261130_152952_launchpad_settings_fields from './20261130_152952_launchpad_settings_fields';
import * as migration_20261130_155235_launchpad_ai_tokens from './20261130_155235_launchpad_ai_tokens';
import * as migration_20261130_164144_launchpad_billing from './20261130_164144_launchpad_billing';
import * as migration_20261130_211904_launchpad_domain_checks from './20261130_211904_launchpad_domain_checks';
import * as migration_20261130_213851_launchpad_abuse from './20261130_213851_launchpad_abuse';
import * as migration_20261130_221550_launchpad_azure from './20261130_221550_launchpad_azure';
import * as migration_20261202_001100_launchpad_storage from './20261202_001100_launchpad_storage';
import * as migration_20261202_130015_coupons from './20261202_130015_coupons';
import * as migration_20261202_150518_launchpad_oauth from './20261202_150518_launchpad_oauth';
import * as migration_20261203_101915_launchpad_uploads from './20261203_101915_launchpad_uploads';
import * as migration_20261203_162018_launchpad_templates from './20261203_162018_launchpad_templates';
import * as migration_20261203_203219_no_web_hosting_new_docs from './20261203_203219_no_web_hosting_new_docs';
import * as migration_20261203_205324_launchpad_backups from './20261203_205324_launchpad_backups';
import * as migration_20261203_231503_resources_hub from './20261203_231503_resources_hub';
import * as migration_20261204_112347_account_assistant from './20261204_112347_account_assistant';
import * as migration_20261204_180307_seo_settings from './20261204_180307_seo_settings';
import * as migration_20261206_060848_two_factor from './20261206_060848_two_factor';
import * as migration_20261206_064225_passkeys from './20261206_064225_passkeys';
import * as migration_20261206_145532_home_rework from './20261206_145532_home_rework';
import * as migration_20261207_042135_stripe_event_handled from './20261207_042135_stripe_event_handled';
import * as migration_20261207_123512_supplier_contact_key from './20261207_123512_supplier_contact_key';
import * as migration_20261207_230838_social_logins from './20261207_230838_social_logins';
import * as migration_20261208_204359_build_builder from './20261208_204359_build_builder';
import * as migration_20261208_212940_build_live_version from './20261208_212940_build_live_version';
import * as migration_20261208_213943_build_plans from './20261208_213943_build_plans';
import * as migration_20261208_223853_build_settings from './20261208_223853_build_settings';
import * as migration_20261209_063232_build_messages_project_optional from './20261209_063232_build_messages_project_optional';

export const migrations = [
  {
    up: migration_20261121_012154_initial.up,
    down: migration_20261121_012154_initial.down,
    name: '20261121_012154_initial',
  },
  {
    up: migration_20261121_095904_remove_page_plan_lists.up,
    down: migration_20261121_095904_remove_page_plan_lists.down,
    name: '20261121_095904_remove_page_plan_lists',
  },
  {
    up: migration_20261121_095911_billing.up,
    down: migration_20261121_095911_billing.down,
    name: '20261121_095911_billing',
  },
  {
    up: migration_20261127_082401_coming_soon.up,
    down: migration_20261127_082401_coming_soon.down,
    name: '20261127_082401_coming_soon',
  },
  {
    up: migration_20261127_233027_service_products.up,
    down: migration_20261127_233027_service_products.down,
    name: '20261127_233027_service_products',
  },
  {
    up: migration_20261127_233802_pricing.up,
    down: migration_20261127_233802_pricing.down,
    name: '20261127_233802_pricing',
  },
  {
    up: migration_20261127_235430_orders_suppliers.up,
    down: migration_20261127_235430_orders_suppliers.down,
    name: '20261127_235430_orders_suppliers',
  },
  {
    up: migration_20261128_003011_email.up,
    down: migration_20261128_003011_email.down,
    name: '20261128_003011_email',
  },
  {
    up: migration_20261128_004048_premium_email.up,
    down: migration_20261128_004048_premium_email.down,
    name: '20261128_004048_premium_email',
  },
  {
    up: migration_20261128_005657_renewals_refunds.up,
    down: migration_20261128_005657_renewals_refunds.down,
    name: '20261128_005657_renewals_refunds',
  },
  {
    up: migration_20261128_010925_cloudflare.up,
    down: migration_20261128_010925_cloudflare.down,
    name: '20261128_010925_cloudflare',
  },
  {
    up: migration_20261128_011815_support.up,
    down: migration_20261128_011815_support.down,
    name: '20261128_011815_support',
  },
  {
    up: migration_20261128_083222_staff_tools.up,
    down: migration_20261128_083222_staff_tools.down,
    name: '20261128_083222_staff_tools',
  },
  {
    up: migration_20261129_111058_email_setup.up,
    down: migration_20261129_111058_email_setup.down,
    name: '20261129_111058_email_setup',
  },
  {
    up: migration_20261129_214600_google_workspace.up,
    down: migration_20261129_214600_google_workspace.down,
    name: '20261129_214600_google_workspace',
  },
  {
    up: migration_20261129_232922_pricing_cost_lock.up,
    down: migration_20261129_232922_pricing_cost_lock.down,
    name: '20261129_232922_pricing_cost_lock',
  },
  {
    up: migration_20261130_002034_plan_intro_offer.up,
    down: migration_20261130_002034_plan_intro_offer.down,
    name: '20261130_002034_plan_intro_offer',
  },
  {
    up: migration_20261130_145330_launchpad_page.up,
    down: migration_20261130_145330_launchpad_page.down,
    name: '20261130_145330_launchpad_page',
  },
  {
    up: migration_20261130_150947_launchpad_core.up,
    down: migration_20261130_150947_launchpad_core.down,
    name: '20261130_150947_launchpad_core',
  },
  {
    up: migration_20261130_152952_launchpad_settings_fields.up,
    down: migration_20261130_152952_launchpad_settings_fields.down,
    name: '20261130_152952_launchpad_settings_fields',
  },
  {
    up: migration_20261130_155235_launchpad_ai_tokens.up,
    down: migration_20261130_155235_launchpad_ai_tokens.down,
    name: '20261130_155235_launchpad_ai_tokens',
  },
  {
    up: migration_20261130_164144_launchpad_billing.up,
    down: migration_20261130_164144_launchpad_billing.down,
    name: '20261130_164144_launchpad_billing',
  },
  {
    up: migration_20261130_211904_launchpad_domain_checks.up,
    down: migration_20261130_211904_launchpad_domain_checks.down,
    name: '20261130_211904_launchpad_domain_checks',
  },
  {
    up: migration_20261130_213851_launchpad_abuse.up,
    down: migration_20261130_213851_launchpad_abuse.down,
    name: '20261130_213851_launchpad_abuse',
  },
  {
    up: migration_20261130_221550_launchpad_azure.up,
    down: migration_20261130_221550_launchpad_azure.down,
    name: '20261130_221550_launchpad_azure',
  },
  {
    up: migration_20261202_001100_launchpad_storage.up,
    down: migration_20261202_001100_launchpad_storage.down,
    name: '20261202_001100_launchpad_storage',
  },
  {
    up: migration_20261202_130015_coupons.up,
    down: migration_20261202_130015_coupons.down,
    name: '20261202_130015_coupons',
  },
  {
    up: migration_20261202_150518_launchpad_oauth.up,
    down: migration_20261202_150518_launchpad_oauth.down,
    name: '20261202_150518_launchpad_oauth',
  },
  {
    up: migration_20261203_101915_launchpad_uploads.up,
    down: migration_20261203_101915_launchpad_uploads.down,
    name: '20261203_101915_launchpad_uploads',
  },
  {
    up: migration_20261203_162018_launchpad_templates.up,
    down: migration_20261203_162018_launchpad_templates.down,
    name: '20261203_162018_launchpad_templates',
  },
  {
    up: migration_20261203_203219_no_web_hosting_new_docs.up,
    down: migration_20261203_203219_no_web_hosting_new_docs.down,
    name: '20261203_203219_no_web_hosting_new_docs',
  },
  {
    up: migration_20261203_205324_launchpad_backups.up,
    down: migration_20261203_205324_launchpad_backups.down,
    name: '20261203_205324_launchpad_backups',
  },
  {
    up: migration_20261203_231503_resources_hub.up,
    down: migration_20261203_231503_resources_hub.down,
    name: '20261203_231503_resources_hub',
  },
  {
    up: migration_20261204_112347_account_assistant.up,
    down: migration_20261204_112347_account_assistant.down,
    name: '20261204_112347_account_assistant',
  },
  {
    up: migration_20261204_180307_seo_settings.up,
    down: migration_20261204_180307_seo_settings.down,
    name: '20261204_180307_seo_settings',
  },
  {
    up: migration_20261206_060848_two_factor.up,
    down: migration_20261206_060848_two_factor.down,
    name: '20261206_060848_two_factor',
  },
  {
    up: migration_20261206_064225_passkeys.up,
    down: migration_20261206_064225_passkeys.down,
    name: '20261206_064225_passkeys',
  },
  {
    up: migration_20261206_145532_home_rework.up,
    down: migration_20261206_145532_home_rework.down,
    name: '20261206_145532_home_rework',
  },
  {
    up: migration_20261207_042135_stripe_event_handled.up,
    down: migration_20261207_042135_stripe_event_handled.down,
    name: '20261207_042135_stripe_event_handled',
  },
  {
    up: migration_20261207_123512_supplier_contact_key.up,
    down: migration_20261207_123512_supplier_contact_key.down,
    name: '20261207_123512_supplier_contact_key',
  },
  {
    up: migration_20261207_230838_social_logins.up,
    down: migration_20261207_230838_social_logins.down,
    name: '20261207_230838_social_logins',
  },
  {
    up: migration_20261208_204359_build_builder.up,
    down: migration_20261208_204359_build_builder.down,
    name: '20261208_204359_build_builder',
  },
  {
    up: migration_20261208_212940_build_live_version.up,
    down: migration_20261208_212940_build_live_version.down,
    name: '20261208_212940_build_live_version',
  },
  {
    up: migration_20261208_213943_build_plans.up,
    down: migration_20261208_213943_build_plans.down,
    name: '20261208_213943_build_plans',
  },
  {
    up: migration_20261208_223853_build_settings.up,
    down: migration_20261208_223853_build_settings.down,
    name: '20261208_223853_build_settings',
  },
  {
    up: migration_20261209_063232_build_messages_project_optional.up,
    down: migration_20261209_063232_build_messages_project_optional.down,
    name: '20261209_063232_build_messages_project_optional'
  },
];
