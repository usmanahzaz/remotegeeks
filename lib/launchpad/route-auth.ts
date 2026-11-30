import 'server-only';
import { headers } from 'next/headers';
import { getPayloadClient } from '@/lib/panel/session';

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

/** For Launchpad route handlers: the signed-in customer's organisation IDs, or null. */
export async function customerOrgs(): Promise<{ customerId: number; orgIds: number[] } | null> {
  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: await headers() }).catch(() => ({ user: null }));
  if (!user || user.collection !== 'customers') return null;
  const { docs } = await payload.find({ collection: 'memberships', where: { customer: { equals: user.id } }, limit: 100, depth: 0, overrideAccess: true });
  return { customerId: user.id as number, orgIds: docs.map((m) => idOf(m.organisation)) };
}

export const unauthorized = () => new Response(JSON.stringify({ error: 'Not signed in' }), { status: 401, headers: { 'content-type': 'application/json' } });
export const notFound = () => new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'content-type': 'application/json' } });
export { idOf };
