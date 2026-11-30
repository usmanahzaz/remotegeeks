import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPayload } from 'payload';
import config from '@payload-config';
import type { Customer, Organisation, Membership } from '@/cms/payload-types';
import { ipFrom } from '@/lib/rate-limit';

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

/**
 * "Resume" cookie: remembers where a new customer was heading (e.g. the email plan they picked)
 * across sign-up → email confirmation → sign-in, so they land back on their half-finished order.
 */
const RESUME_COOKIE = 'rg-resume';
const isPanelPath = (v: unknown): v is string => typeof v === 'string' && v.startsWith('/panel') && !v.startsWith('//');
export async function setResume(next: string, email: string) {
  if (!isPanelPath(next) || next === '/panel') return;
  (await cookies()).set(RESUME_COOKIE, JSON.stringify({ next, email }), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 2 * 24 * 60 * 60 });
}
export async function getResume(): Promise<{ next?: string; email?: string }> {
  try {
    const v = JSON.parse((await cookies()).get(RESUME_COOKIE)?.value ?? '{}') as { next?: unknown; email?: unknown };
    return { next: isPanelPath(v.next) ? v.next : undefined, email: typeof v.email === 'string' ? v.email.slice(0, 200) : undefined };
  } catch { return {}; }
}
export async function clearResume() {
  (await cookies()).delete(RESUME_COOKIE);
}
/** Pages a signed-out visitor reaches by clicking "Buy" — send them to sign-up rather than sign-in. */
export const isBuyingPath = (path: string) => /^\/panel\/(email\/new|checkout)(\/|\?|$)|^\/panel\/domains\?(.*&)?q=/.test(path);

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
    if (here && isBuyingPath(here)) redirect(`/panel/signup?next=${encodeURIComponent(here)}`);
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
    ip: ipFrom(h) === 'unknown' ? undefined : ipFrom(h),
    userAgent: h.get('user-agent') || undefined,
  };
}
