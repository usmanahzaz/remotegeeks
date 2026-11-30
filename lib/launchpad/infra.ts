import 'server-only';
import fs from 'fs';
import path from 'path';
import { cache } from 'react';
import { getPayload } from 'payload';
import config from '@payload-config';
import { INFRA_PROVIDERS, defaultInfraProviders, type InfraProvider } from '@/cms/globals/LaunchpadSettings';

export type InfraBadge = { value: InfraProvider; label: string; trademark: string; logo: string | null };

const LOGO_DIR = path.join(process.cwd(), 'public', 'brand', 'infra');
const LOGO_EXT = ['svg', 'png', 'webp'];

/** An approved logo file dropped into /public/brand/infra/<provider>.<ext>, if there is one. */
function logoFor(value: string): string | null {
  for (const ext of LOGO_EXT) {
    if (fs.existsSync(path.join(LOGO_DIR, `${value}.${ext}`))) return `/brand/infra/${value}.${ext}`;
  }
  return null;
}

/**
 * Cloud providers we actually run customer apps on (Launchpad settings in the admin).
 * Falls back to INFRA_PROVIDERS / Google Cloud if the settings were never saved or the DB is unreachable.
 */
export const getInfraProviders = cache(async (): Promise<InfraBadge[]> => {
  let selected: string[] = defaultInfraProviders();
  try {
    const payload = await getPayload({ config });
    const doc = await payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true });
    if (doc?.updatedAt && Array.isArray(doc.infraProviders)) selected = doc.infraProviders;
  } catch (err) {
    console.error('[launchpad] using default infrastructure providers', err);
  }
  return INFRA_PROVIDERS.filter((p) => selected.includes(p.value)).map((p) => ({ ...p, logo: logoFor(p.value) }));
});
