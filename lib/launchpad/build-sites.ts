import type { Where } from 'payload';

/**
 * Sites put live by RemoteGeeks Build are Launchpad apps (uploaded files, source.template = BUILD_SITE). They are paid
 * for by the Build plan, not the Launchpad plan: Launchpad's app count, build minutes, bandwidth, CPU/RAM limits and
 * billing pauses all leave them out. The Build plan's own live-site allowance applies instead (lib/build/live.ts).
 */
export const BUILD_SITE = 'rg-build';

export const isBuildSite = (app: { source?: { kind?: string | null; template?: string | null } | null }) =>
  app.source?.kind === 'upload' && app.source?.template === BUILD_SITE;

/** Matches every app except Build sites (a missing template counts as "not a Build site"). */
export const notBuildSite: Where = { or: [{ 'source.template': { exists: false } }, { 'source.template': { not_equals: BUILD_SITE } }] };

/** The account's Launchpad apps: the ones its Launchpad plan pays for. */
export const launchpadAppsOf = (organisationId: number): Where => ({ and: [{ organisation: { equals: organisationId } }, notBuildSite] });

/** CPU and memory for a Build site: static files served by a small web server. */
export const BUILD_SITE_LIMITS = { cpus: 0.25, memoryMb: 256 };
