import 'server-only';
import { headers } from 'next/headers';

/** Origin the customer is using right now (portal.remotegeeks.com or the main site), for links back from Stripe. */
export async function currentOrigin() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  if (!host) return process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.includes('.localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}
