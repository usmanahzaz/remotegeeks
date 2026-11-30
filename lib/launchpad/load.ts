import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';

/** The app named in the URL, if it belongs to the signed-in customer's organisation (else 404). */
export const loadApp = cache(async (ref: string) => {
  const ctx = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-apps', where: { and: [{ ref: { equals: ref } }, { organisation: { equals: ctx.organisation.id } }] }, limit: 1, depth: 1, user: ctx.customer, overrideAccess: false });
  const app = docs[0];
  if (!app) notFound();
  return { ...ctx, app, canManage: ctx.role === 'owner' || ctx.role === 'developer' };
});
