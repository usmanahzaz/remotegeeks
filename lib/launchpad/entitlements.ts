
/**
 * The one place that answers "what is this account allowed to do in Launchpad?".
 * Every action (create app, add domain, create database, AI request) checks it.
 *
 * Milestone 4 reads these from the organisation's Launchpad plan (Billing → Plans → entitlements).
 * Until then every account gets the starter allowance below, so the portal can be built and demoed.
 */
export type Entitlements = {
  plan: string;
  source: 'plan' | 'default';
  maxApps: number;
  cpus: number;
  memoryMb: number;
  bandwidthGb: number;
  customDomains: boolean;
  maxDatabases: number;
  previewDeploys: boolean;
  aiRequestsPerMonth: number;
  sleepWhenIdle: boolean;
};

const DEFAULT: Entitlements = {
  plan: 'Trial',
  source: 'default',
  maxApps: 3,
  cpus: 0.5,
  memoryMb: 512,
  bandwidthGb: 5,
  customDomains: true,
  maxDatabases: 1,
  previewDeploys: false,
  aiRequestsPerMonth: 50,
  sleepWhenIdle: false,
};

export async function getEntitlements(_organisationId: number): Promise<Entitlements> {
  return DEFAULT;
}
