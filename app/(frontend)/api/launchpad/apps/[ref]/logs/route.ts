import { getPayloadClient } from '@/lib/panel/session';
import { getProvider } from '@/lib/launchpad/provider';
import { customerOrgs, notFound, unauthorized } from '@/lib/launchpad/route-auth';
import { hit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/** Recent runtime logs for an app (polled by the Logs tab). */
export async function GET(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const who = await customerOrgs();
  if (!who) return unauthorized();
  if (!hit('lplogs', `c${who.customerId}`)) return new Response('Too many requests', { status: 429 });
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-apps', where: { and: [{ ref: { equals: (await params).ref } }, { organisation: { in: who.orgIds } }] }, limit: 1, depth: 0, overrideAccess: true });
  const app = docs[0];
  if (!app?.providerRef) return notFound();
  const lines = Math.min(500, Math.max(10, Number(new URL(req.url).searchParams.get('lines')) || 200));
  const logs = await getProvider().getRuntimeLogs(app.providerRef, { lines });
  return Response.json({ lines: logs, running: app.status === 'live' }, { headers: { 'cache-control': 'no-store' } });
}
