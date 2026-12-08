import 'server-only';
import { getPayloadClient } from './session';
import { launchpadAppsOf } from '@/lib/launchpad/build-sites';

/**
 * What the account has of each product, for the sidebar: a number beside products in use, and a quieter look for
 * products the customer hasn't got yet (they stay visible: the sidebar is also where the next product is found).
 * `null` = has the product but there is nothing to count (a Launchpad plan with no apps yet).
 */
export type NavCounts = Record<'/panel/domains' | '/panel/email' | '/panel/workspace' | '/panel/launchpad', number | null>;

export async function navCounts(organisationId: number): Promise<NavCounts> {
  const payload = await getPayloadClient();
  const org = { organisation: { equals: organisationId } };
  const services = (product: string, statuses?: string[]) =>
    payload.count({ collection: 'services', where: { and: [org, { product: { equals: product } }, statuses ? { status: { in: statuses } } : { status: { not_equals: 'cancelled' } }] }, overrideAccess: true });
  try {
    const [domains, email, workspace, apps, plan] = await Promise.all([
      payload.count({ collection: 'domains', where: { and: [org, { status: { not_equals: 'gone' } }] }, overrideAccess: true }),
      services('email'),
      services('workspace'),
      payload.count({ collection: 'launchpad-apps', where: launchpadAppsOf(organisationId), overrideAccess: true }),
      services('launchpad', ['active', 'provisioning', 'past_due', 'suspended']),
    ]);
    return {
      '/panel/domains': domains.totalDocs,
      '/panel/email': email.totalDocs,
      '/panel/workspace': workspace.totalDocs,
      '/panel/launchpad': apps.totalDocs || (plan.totalDocs ? null : 0),
    };
  } catch (err) {
    // The menu must never break the portal: without counts every product simply looks the same
    console.error('[panel] nav counts failed', err);
    return { '/panel/domains': null, '/panel/email': null, '/panel/workspace': null, '/panel/launchpad': null };
  }
}
