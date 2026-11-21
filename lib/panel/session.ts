import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPayload } from 'payload';
import config from '@payload-config';
import type { Customer, Organisation, Membership } from '@/cms/payload-types';

export const getPayloadClient = () => getPayload({ config });

/** Name of the session cookie (Payload's cookiePrefix + "-token"). */
export const SESSION_COOKIE = 'rg-token';
export const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // matches Customers.auth.tokenExpiration

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The signed-in customer, or null (staff sessions don't count as customers). */
export const getCustomer = cache(async (): Promise<Customer | null> => {
  const requestHeaders = await headers(); // read the request first: marks the page dynamic before any DB work
  const payload = await getPayloadClient();
  try {
    const { user } = await payload.auth({ headers: requestHeaders });
    return user && user.collection === 'customers' ? (user as Customer) : null;
  } catch {
    return null;
  }
});

export type PanelContext = {
  customer: Customer;
  organisation: Organisation;
  role: Membership['role'];
  organisations: { organisation: Organisation; role: Membership['role'] }[];
};

/** For panel pages: the customer and their current organisation, or redirect to login. */
export const requirePanel = cache(async (): Promise<PanelContext> => {
  const customer = await getCustomer();
  if (!customer) {
    const here = (await headers()).get('x-url');
    redirect(here && here !== '/panel' ? `/panel/login?next=${encodeURIComponent(here)}` : '/panel/login');
  }
  const payload = await getPayloadClient();
  const { docs } = await payload.find({
    collection: 'memberships',
    where: { customer: { equals: customer.id } },
    depth: 1,
    limit: 50,
    sort: 'createdAt',
    overrideAccess: true,
  });
  const organisations = docs
    .filter((m) => typeof m.organisation === 'object')
    .map((m) => ({ organisation: m.organisation as Organisation, role: m.role }));
  if (organisations.length === 0) redirect('/panel/login?error=no-organisation');
  // Multi-organisation switching arrives with teams (milestone 7); use the first for now.
  const current = organisations[0];
  return { customer, organisation: current.organisation, role: current.role, organisations };
});

export async function requestMeta() {
  const h = await headers();
  return {
    ip: h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || undefined,
    userAgent: h.get('user-agent') || undefined,
  };
}
