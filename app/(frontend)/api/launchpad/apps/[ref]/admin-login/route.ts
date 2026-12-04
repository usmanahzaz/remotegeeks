import { NextResponse } from 'next/server';
import { audit } from '@/cms/audit';
import { getPayloadClient } from '@/lib/panel/session';
import { templateLoginUrl } from '@/lib/launchpad/template-deploy';
import { customerOrgs, idOf } from '@/lib/launchpad/route-auth';
import { hit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const noStore = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };

/**
 * The "WordPress admin" button: signs the owner straight into their ready-made app's own admin, with a fresh one-time
 * link (valid two minutes, accepted once). Only for people who may manage the account's apps.
 */
export async function GET(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const back = new URL(`/panel/launchpad/apps/${encodeURIComponent(ref)}`, req.url);
  const who = await customerOrgs();
  if (!who) return NextResponse.redirect(new URL(`/panel/login?next=${encodeURIComponent(back.pathname)}`, req.url), { headers: noStore });
  if (!hit('lpedit', `c${who.customerId}`)) return new Response('Too many requests. Wait a minute and try again.', { status: 429, headers: noStore });
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-apps', where: { and: [{ ref: { equals: ref } }, { organisation: { in: who.orgIds } }] }, limit: 1, depth: 0, overrideAccess: true });
  const app = docs[0];
  if (!app) return new Response('Not found', { status: 404, headers: noStore });
  const role = await payload.find({ collection: 'memberships', where: { and: [{ customer: { equals: who.customerId } }, { organisation: { equals: idOf(app.organisation) } }, { role: { in: ['owner', 'developer'] } }] }, limit: 1, depth: 0, overrideAccess: true });
  if (!role.docs.length) return NextResponse.redirect(back, { headers: noStore });
  const url = await templateLoginUrl(app);
  if (!url) return NextResponse.redirect(back, { headers: noStore });
  await audit(payload, { action: 'launchpad.app_admin_login', actorType: 'customer', actorId: String(who.customerId), entity: 'launchpad-apps', entityId: String(app.id), meta: { app: app.ref } });
  return NextResponse.redirect(url, { status: 303, headers: noStore });
}
