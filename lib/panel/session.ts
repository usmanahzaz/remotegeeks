import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import crypto from 'crypto';
import { getFieldsToSign, getPayload, jwtSign, type Payload } from 'payload';
import config from '@payload-config';
import type { Customer, Organisation, Membership } from '@/cms/payload-types';
import { ipFrom } from '@/lib/rate-limit';
import { SIGNUP_PROOF_COOKIE, SIGNUP_PROOF_TTL_MS, makeSignupProof, readSignupProof } from './signup-proof';
import { PENDING_COOKIE, PENDING_TTL_MS, makePending, readPending } from '@/lib/auth/two-factor';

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

/** Marks this browser as the one that just created `customerId`'s account (see lib/panel/signup-proof.ts). */
export async function setSignupProof(customerId: number) {
  (await cookies()).set(SIGNUP_PROOF_COOKIE, makeSignupProof(process.env.PAYLOAD_SECRET ?? '', customerId), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SIGNUP_PROOF_TTL_MS / 1000 });
}
export async function signupProofCustomer() {
  return readSignupProof(process.env.PAYLOAD_SECRET ?? '', (await cookies()).get(SIGNUP_PROOF_COOKIE)?.value);
}
export async function clearSignupProof() {
  (await cookies()).delete(SIGNUP_PROOF_COOKIE);
}

/** Two-step sign-in: the password was right, the code is still to come (see lib/auth/two-factor.ts). */
export async function setTwoFactorPending(customerId: number) {
  (await cookies()).set(PENDING_COOKIE, makePending(process.env.PAYLOAD_SECRET ?? '', customerId), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: PENDING_TTL_MS / 1000 });
}
export async function twoFactorPendingCustomer() {
  return readPending(process.env.PAYLOAD_SECRET ?? '', (await cookies()).get(PENDING_COOKIE)?.value);
}
export async function clearTwoFactorPending() {
  (await cookies()).delete(PENDING_COOKIE);
}

/**
 * Signs a customer in without their password: only for the email-confirmation link opened in the browser that created
 * the account, and after the second step of two-step sign-in. Does what Payload's own login does after checking the password: a session on the customer, a signed token.
 */
export async function startCustomerSession(payload: Payload, customerId: number, opts: { twoFactorPassed?: boolean } = {}) {
  const collectionConfig = payload.collections.customers.config;
  type Raw = { id: number; email: string; _verified?: boolean; lockUntil?: string | null; twoFactorMethod?: string | null; sessions?: { id: string; createdAt?: string | Date; expiresAt: string | Date }[] };
  const user = (await payload.db.findOne({ collection: 'customers', where: { id: { equals: customerId } } })) as Raw | null;
  // No password is used here (confirmation link, passkey, finished second step), so the password lock-out doesn't
  // apply: someone who only knows the email can't lock the real owner out of their passkey this way
  if (!user || !user._verified) return false;
  // Accounts with two-step sign-in only get a session here once the code has been checked (lib/panel/two-factor-actions.ts)
  if (user.twoFactorMethod && user.twoFactorMethod !== 'off' && !opts.twoFactorPassed) return false;
  let sid: string | undefined;
  if (collectionConfig.auth.useSessions) {
    sid = crypto.randomUUID();
    const now = new Date();
    const sessions = [...(user.sessions ?? []).filter((x) => new Date(x.expiresAt) > now), { id: sid, createdAt: now, expiresAt: new Date(now.getTime() + collectionConfig.auth.tokenExpiration * 1000) }];
    await payload.db.updateOne({ id: user.id, collection: 'customers', data: { sessions }, returning: false });
  }
  const fieldsToSign = getFieldsToSign({ collectionConfig, email: user.email, sid, user: { ...user, collection: 'customers' } as never });
  const { token } = await jwtSign({ fieldsToSign, secret: payload.secret, tokenExpiration: collectionConfig.auth.tokenExpiration });
  await setSessionCookie(token);
  return true;
}

/**
 * Did this browser sign in within the last `maxAgeMs`? A fresh sign-in counts as confirming it's you: a passkey can then
 * be added without typing the password again (customers who signed up with Google etc. have none to type).
 */
export const FRESH_SESSION_MS = 15 * 60_000;
export async function isFreshSession(payload: Payload, customer: { id: number; _sid?: string }, maxAgeMs = FRESH_SESSION_MS, now = Date.now()) {
  if (!customer._sid) return false;
  const raw = (await payload.db.findOne({ collection: 'customers', where: { id: { equals: customer.id } } })) as { sessions?: { id: string; createdAt?: string | Date }[] } | null;
  const created = raw?.sessions?.find((x) => x.id === customer._sid)?.createdAt;
  return !!created && now - new Date(created).getTime() < maxAgeMs;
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
export const isBuyingPath = (path: string) => /^\/panel\/(email\/new|checkout|launchpad\/plans)(\/|\?|$)|^\/panel\/domains\?(.*&)?q=|^\/panel\/build\/plans\?(.*&)?plan=/.test(path);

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
    // "See plans" from the website without a plan picked: show the public prices first, not a sign-up form
    if (here && /^\/panel\/launchpad\/plans\/?(\?(?!.*\bplan=).*)?$/.test(here)) redirect(`${process.env.NEXT_PUBLIC_SERVER_URL || ''}/launchpad#pricing`);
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
