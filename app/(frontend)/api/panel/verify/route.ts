import { cookies } from 'next/headers';
import { audit } from '@/cms/audit';
import { isSafeNext } from '@/lib/panel/next';
import { clearResume, clearSignupProof, getCustomer, getPayloadClient, getResume, requestMeta, signupProofCustomer, startCustomerSession } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';

export const dynamic = 'force-dynamic';

/**
 * The email confirmation link ends here (via /panel/verify, which old emails point to).
 *  - confirms the email
 *  - opened in the browser that created the account: signs in and continues where they left off (the plan they picked)
 *  - opened anywhere else: asks to sign in, then continues to the same place
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = await currentOrigin();
  const token = url.searchParams.get('token') ?? '';
  const asked = url.searchParams.get('next');
  const resume = await getResume();
  const next = isSafeNext(asked) ? asked : resume.next;
  const to = (path: string) => Response.redirect(`${origin}${path}`, 303);
  const expired = () => to(`/panel/verify?expired=1${next ? `&next=${encodeURIComponent(next)}` : ''}`);
  if (!/^[a-f0-9]{20,80}$/i.test(token)) return expired();

  const payload = await getPayloadClient();
  const found = await payload.find({ collection: 'customers', where: { _verificationToken: { equals: token } } as never, limit: 1, depth: 0, overrideAccess: true, showHiddenFields: true });
  const customer = found.docs[0];
  if (!customer) {
    // Used already (a second click, or a mail scanner opened it first): fine if they're signed in, else sign in
    if (await getCustomer()) return to(next ?? '/panel');
    return expired();
  }
  try {
    await payload.verifyEmail({ collection: 'customers', token });
  } catch {
    return expired();
  }
  const meta = await requestMeta();
  // Ad conversion "sign-up": picked up once by the page tags, and only if the visitor allowed them
  const host = new URL(origin).hostname;
  (await cookies()).set('rg-conv', `sign_up:c${customer.id}`, { path: '/', maxAge: 3600, sameSite: 'lax', secure: origin.startsWith('https:'), httpOnly: false, ...(/(^|\.)remotegeeks\.com$/.test(host) ? { domain: '.remotegeeks.com' } : {}) });
  await audit(payload, { action: 'customer.email_verified', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'customers', entityId: String(customer.id), ...meta });

  if ((await signupProofCustomer()) === customer.id && (await startCustomerSession(payload, customer.id))) {
    await clearSignupProof();
    await clearResume();
    await payload.update({ collection: 'customers', id: customer.id, data: { lastLoginAt: new Date().toISOString() }, overrideAccess: true, context: { skipAudit: true } }).catch(() => undefined);
    await audit(payload, { action: 'auth.login', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'customers', entityId: String(customer.id), meta: { via: 'email confirmation' }, ...meta });
    return to(next ?? '/panel');
  }
  const qs = new URLSearchParams({ verified: '1', ...(next ? { next } : {}), email: customer.email });
  return to(`/panel/login?${qs}`);
}
