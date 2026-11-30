import type { CollectionAfterChangeHook } from 'payload';
import type { LaunchpadApp } from '@/cms/payload-types';
import { isStaffUser } from '@/cms/access';
import { audit } from '@/cms/audit';

/**
 * Staff suspend or unsuspend an app by changing its Status in the admin.
 * Suspending stops the container and pauses custom domains (data and settings are kept);
 * unsuspending starts it again. Billing-driven suspension (milestone 4) uses the same path.
 */
export const suspendHook: CollectionAfterChangeHook<LaunchpadApp> = async ({ doc, previousDoc, req, operation }) => {
  if (operation !== 'update' || !isStaffUser(req.user)) return doc;
  const was = previousDoc?.status === 'suspended';
  const now = doc.status === 'suspended';
  if (was === now || !doc.providerRef) return doc;
  const { getProvider } = await import('./provider'); // lazy: this file is loaded by the Payload config
  const provider = getProvider();
  if (now) {
    await provider.stop(doc.providerRef).catch((err) => console.error('[launchpad] suspend: stop failed', err));
    await req.payload.update({ collection: 'launchpad-app-domains', where: { app: { equals: doc.id } }, data: { disabledReason: 'App suspended' }, overrideAccess: true, req });
  } else {
    await provider.start(doc.providerRef).catch((err) => console.error('[launchpad] unsuspend: start failed', err));
    await req.payload.update({ collection: 'launchpad-app-domains', where: { app: { equals: doc.id } }, data: { disabledReason: null }, overrideAccess: true, req });
  }
  await audit(req.payload, { action: now ? 'launchpad.app_suspended' : 'launchpad.app_unsuspended', actorType: 'staff', actorId: String(req.user.id), entity: 'launchpad-apps', entityId: String(doc.id), meta: { app: doc.ref, reason: doc.suspendedReason ?? null } });
  return doc;
};
