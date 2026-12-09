'use server';

import { cookies } from 'next/headers';
import crypto from 'crypto';
import { allowed, hit, TOO_MANY } from '@/lib/rate-limit';
import { redirect } from 'next/navigation';
import { isOwnOrigin, isSafeNext } from './next';
import { currentOrigin } from './url';
import { LockedAuth, UnverifiedEmail } from 'payload';
import { audit } from '@/cms/audit';
import { layout, verifyEmailHtml } from '@/cms/emails';
import { SESSION_COOKIE, clearResume, clearSessionCookie, getCustomer, getPayloadClient, getResume, requestMeta, requirePanel, setResume, setSessionCookie, setSignupProof, setTwoFactorPending } from './session';
import { isTwoFactorRequired } from '@/lib/auth/two-factor-error';
import { revokeTokenSession, sendEmailCode } from '@/lib/auth/two-factor-server';
import { unlinkAllProviders } from '@/lib/auth/social-server';

/**
 * Customer account actions, called from the panel's forms.
 * Each returns a FormState the form renders; success paths usually redirect.
 */
export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string>;
  values?: Record<string, string>;
  code?: 'unverified' | 'locked';
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 10;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const safeNext = (v: string) => (isSafeNext(v) ? v : '/panel');

/**
 * Payload's auth errors, recognised by name too: in the production build the class Payload throws isn't always the
 * same object as the one imported here, so `instanceof` alone missed "email not confirmed" on staging and showed
 * "That email and password don't match" for a right password.
 */
const isAuthError = (err: unknown, cls: typeof UnverifiedEmail | typeof LockedAuth, name: string) => err instanceof cls || (err as { name?: string } | null)?.name === name;

/**
 * Staging and local skip email confirmation: their emails only reach the test inbox, so confirming adds nothing while
 * developing. The live site always requires it. REQUIRE_EMAIL_CONFIRM=on brings it back elsewhere (to test that flow).
 */
const skipEmailConfirm = () =>
  (process.env.RAILWAY_ENVIRONMENT_NAME ?? '').toLowerCase() !== 'live' && (process.env.REQUIRE_EMAIL_CONFIRM ?? '').toLowerCase() !== 'on';

async function markVerified(payload: Awaited<ReturnType<typeof getPayloadClient>>, id: number) {
  await payload.update({ collection: 'customers', id, data: { _verified: true, _verificationToken: null } as never, overrideAccess: true, context: { skipAudit: true } });
}

function passwordProblem(pw: string) {
  if (pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (pw.length > 200) return 'That password is too long.';
  return undefined;
}

/* ---------------- Sign up ---------------- */
export async function signUp(_: FormState, fd: FormData): Promise<FormState> {
  const values = { name: str(fd, 'name'), email: str(fd, 'email').toLowerCase(), company: str(fd, 'company') };
  const password = String(fd.get('password') ?? '');
  const errors: Record<string, string> = {};
  if (!values.name) errors.name = 'Enter your name.';
  if (!EMAIL_RE.test(values.email)) errors.email = 'Enter a valid email address.';
  const pwErr = passwordProblem(password);
  if (pwErr) errors.password = pwErr;
  if (Object.keys(errors).length) return { errors, values };
  if (!(await allowed('signup'))) return { message: TOO_MANY, values };
  const next = safeNext(str(fd, 'next'));
  const checkEmail = `/panel/check-email?email=${encodeURIComponent(values.email)}${next !== '/panel' ? `&next=${encodeURIComponent(next)}` : ''}`;
  // Bots: a hidden field people never see or fill in. Answered like a normal sign-up so the bot learns nothing.
  if (str(fd, 'website')) redirect(checkEmail);
  // Everyone together: a burst of sign-ups from many addresses at once is a bot run, not customers
  if (!hit('signupall', 'all')) return { message: TOO_MANY, values };

  const payload = await getPayloadClient();
  const meta = await requestMeta();
  const origin = await currentOrigin();
  const here = isOwnOrigin(origin) ? origin : undefined;

  const existing = await payload.count({ collection: 'customers', where: { email: { equals: values.email } }, overrideAccess: true });
  if (existing.totalDocs > 0) {
    // Never say on screen that an address has an account (anyone could check who's a customer). The owner of the
    // address gets an email with sign-in and reset links instead, and the page looks the same as a new sign-up.
    if (hit('verify', `exists|${values.email}`)) {
      const site = here ?? (process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000');
      await payload
        .sendEmail({
          to: values.email,
          subject: 'You already have a RemoteGeeks account',
          html: layout('You already have an account', `<p>Someone, probably you, tried to create a RemoteGeeks account with this email address. You already have one, so nothing was changed.</p><p>Sign in below. If you've forgotten your password, <a href="${site}/panel/forgot-password">reset it here</a>.</p>`, { label: 'Sign in', href: `${site}/panel/login${next !== '/panel' ? `?next=${encodeURIComponent(next)}` : ''}` }),
        })
        .catch((err: unknown) => payload.logger.warn({ err }, 'already-registered email not sent'));
    }
    await setResume(next, values.email);
    redirect(checkEmail);
  }

  let customerId: number | undefined;
  try {
    // Creating the customer sends the verification email (auth.verify)
    const customer = await payload.create({
      collection: 'customers',
      overrideAccess: true,
      data: { name: values.name, email: values.email, password },
      // The confirmation link returns to this address and carries on to where they were heading
      context: { signupOrigin: here, signupNext: next !== '/panel' ? next : undefined },
    });
    customerId = customer.id;
    const org = await payload.create({
      collection: 'organisations',
      overrideAccess: true,
      data: { name: values.company || `${values.name}'s account`, billingEmail: values.email },
    });
    await payload.create({
      collection: 'memberships',
      overrideAccess: true,
      data: { customer: customer.id, organisation: org.id, role: 'owner' },
    });
    // Agreement is shown next to the button ("By creating an account, you agree to …") and recorded here
    await audit(payload, { action: 'customer.signup', actorType: 'customer', actorId: String(customer.id), actorEmail: values.email, entity: 'customers', entityId: String(customer.id), ...meta, meta: { acceptedTerms: true, termsUrl: '/legal/terms', privacyUrl: '/legal/privacy', acceptedAt: new Date().toISOString() } });
  } catch (err) {
    payload.logger.error({ err }, 'signup failed');
    if (customerId) await payload.delete({ collection: 'customers', id: customerId, overrideAccess: true }).catch(() => {});
    return { message: 'We couldn’t create your account. Please try again.', values };
  }

  await setResume(next, values.email);
  if (customerId) await setSignupProof(customerId);
  if (customerId && skipEmailConfirm()) {
    // Staging and local: no confirmation step, straight in
    await markVerified(payload, customerId);
    const result = await payload.login({ collection: 'customers', data: { email: values.email, password } }).catch(() => null);
    if (result?.token) {
      await setSessionCookie(result.token);
      await clearResume();
      redirect(next);
    }
  }
  redirect(checkEmail);
}

/* ---------------- Log in / out ---------------- */
export async function logIn(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, 'email').toLowerCase();
  const password = String(fd.get('password') ?? '');
  const next = safeNext(str(fd, 'next'));
  if (!EMAIL_RE.test(email) || !password) return { message: 'Enter your email and password.', values: { email } };
  if (!(await allowed('login', email))) return { message: TOO_MANY, values: { email } };

  const payload = await getPayloadClient();
  const meta = await requestMeta();
  let twoStep: { id: number; method: string } | undefined;
  try {
    const signIn = () => payload.login({ collection: 'customers', data: { email, password } });
    let result: Awaited<ReturnType<typeof signIn>>;
    try {
      result = await signIn();
    } catch (err) {
      // Right password, email not confirmed: staging and local confirm it now and carry on
      if (!isAuthError(err, UnverifiedEmail, 'UnverifiedEmail') || !skipEmailConfirm()) throw err;
      const { docs } = await payload.find({ collection: 'customers', where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true });
      if (!docs[0]) throw err;
      await markVerified(payload, docs[0].id);
      result = await signIn();
    }
    if (!result.token || !result.user) throw new Error('no token');
    await setSessionCookie(result.token);
    await payload.update({ collection: 'customers', id: result.user.id, data: { lastLoginAt: new Date().toISOString() }, overrideAccess: true, context: { skipAudit: true } });
    await audit(payload, { action: 'auth.login', actorType: 'customer', actorId: String(result.user.id), actorEmail: email, entity: 'customers', entityId: String(result.user.id), ...meta });
  } catch (err) {
    if (isTwoFactorRequired(err)) {
      // Right password, two-step sign-in on: no session yet, just a short-lived pass to the code screen
      const { docs } = await payload.find({ collection: 'customers', where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true });
      const c = docs[0] as ((typeof docs)[number] & { twoFactorMethod?: string | null }) | undefined;
      if (c) twoStep = { id: c.id, method: c.twoFactorMethod ?? 'off' };
    }
    if (twoStep) {
      // The password was right: reset the wrong-password count (Payload only does that on a full sign-in)
      await payload.db.updateOne({ collection: 'customers', id: twoStep.id, data: { loginAttempts: 0, lockUntil: null }, returning: false }).catch(() => undefined);
      await setTwoFactorPending(twoStep.id);
      if (twoStep.method === 'email') await sendEmailCode(payload, twoStep.id, 'signin').catch((e: unknown) => payload.logger.error({ err: e }, 'two-step email code failed'));
      await audit(payload, { action: 'auth.password_ok_two_step', actorType: 'anonymous', actorEmail: email, entity: 'customers', entityId: String(twoStep.id), ...meta });
    } else if (isAuthError(err, UnverifiedEmail, 'UnverifiedEmail')) {
      return { code: 'unverified', message: 'Please confirm your email first. We can send the link again.', values: { email } };
    } else if (isAuthError(err, LockedAuth, 'LockedAuth')) {
      await audit(payload, { action: 'auth.locked', actorType: 'anonymous', actorEmail: email, entity: 'customers', ...meta });
      return { code: 'locked', message: 'Too many attempts. Your account is locked for 15 minutes — or reset your password.', values: { email } };
    } else {
      await audit(payload, { action: 'auth.login_failed', actorType: 'anonymous', actorEmail: email, entity: 'customers', ...meta });
      return { message: 'That email and password don’t match.', values: { email } };
    }
  }
  if (twoStep) redirect(next !== '/panel' ? `/panel/two-step?next=${encodeURIComponent(next)}` : '/panel/two-step');
  await clearResume();
  redirect(next);
}

export async function logOut() {
  const customer = await getCustomer();
  // End the session on the server too, so a copy of the token stops working (not just this browser's cookie)
  if (customer) {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    await revokeTokenSession(await getPayloadClient(), customer.id, token);
  }
  await clearSessionCookie();
  if (customer) {
    const payload = await getPayloadClient();
    await audit(payload, { action: 'auth.logout', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'customers', entityId: String(customer.id), ...(await requestMeta()) });
  }
  redirect('/panel/login?signed-out=1');
}

/* ---------------- Email verification ---------------- */
export async function resendVerification(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, 'email').toLowerCase();
  const generic: FormState = { ok: true, message: 'If that account needs confirming, a new link is on its way.', values: { email } };
  if (!EMAIL_RE.test(email)) return { message: 'Enter a valid email address.', values: { email } };
  if (!(await allowed('verify', email))) return { message: TOO_MANY, values: { email } };

  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'customers', where: { email: { equals: email } }, limit: 1, overrideAccess: true, showHiddenFields: true });
  const customer = docs[0] as (typeof docs)[number] & { _verified?: boolean };
  if (!customer || customer._verified) return generic;

  const token = crypto.randomBytes(20).toString('hex');
  await payload.update({ collection: 'customers', id: customer.id, data: { _verificationToken: token } as never, overrideAccess: true, context: { skipAudit: true } });
  const origin = await currentOrigin();
  await payload.sendEmail({ to: email, subject: 'Confirm your RemoteGeeks email', html: verifyEmailHtml(token, customer.name, { origin: isOwnOrigin(origin) ? origin : undefined, next: (await getResume()).next }) });
  return generic;
}

/* ---------------- Password reset ---------------- */
export async function requestPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, 'email').toLowerCase();
  if (!EMAIL_RE.test(email)) return { message: 'Enter a valid email address.', values: { email } };
  if (!(await allowed('reset', email))) return { message: TOO_MANY, values: { email } };
  const payload = await getPayloadClient();
  try {
    await payload.forgotPassword({ collection: 'customers', data: { email } });
  } catch (err) {
    payload.logger.warn({ err }, 'forgotPassword');
  }
  await audit(payload, { action: 'auth.password_reset_requested', actorType: 'anonymous', actorEmail: email, entity: 'customers', ...(await requestMeta()) });
  // Same answer whether or not the account exists
  return { ok: true, message: 'If an account exists for that email, a reset link is on its way. It works for one hour.', values: { email } };
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const token = str(fd, 'token');
  const password = String(fd.get('password') ?? '');
  const confirm = String(fd.get('confirm') ?? '');
  const errors: Record<string, string> = {};
  const pwErr = passwordProblem(password);
  if (pwErr) errors.password = pwErr;
  else if (password !== confirm) errors.confirm = 'The passwords don’t match.';
  if (Object.keys(errors).length) return { errors };
  if (!(await allowed('reset'))) return { message: TOO_MANY };

  const payload = await getPayloadClient();
  let twoStep = false;
  try {
    // twoFactorDone lets Payload finish the reset; for a two-step account we then throw its token away
    const result = await payload.resetPassword({ collection: 'customers', data: { token, password }, overrideAccess: true, context: { twoFactorDone: true } });
    const user = result.user as { id?: number; twoFactorMethod?: string | null } | undefined;
    twoStep = !!user?.twoFactorMethod && user.twoFactorMethod !== 'off';
    // A reset proves control of the email address and nothing else: every other way in (other browsers' sessions,
    // passkeys someone may have added) is removed, so whoever had access before no longer does
    if (user?.id) await lockOutEveryoneElse(payload, user.id, twoStep ? undefined : result.token);
    if (twoStep && user?.id) await revokeTokenSession(payload, user.id, result.token);
    else if (result.token) await setSessionCookie(result.token);
    await audit(payload, { action: 'auth.password_reset', actorType: 'customer', actorId: String(result.user?.id ?? ''), entity: 'customers', entityId: String(result.user?.id ?? ''), ...(await requestMeta()) });
  } catch {
    return { message: 'This reset link is invalid or has expired. Request a new one.' };
  }
  // A reset link alone never gets past two-step sign-in: sign in with the new password and a code
  if (twoStep) redirect('/panel/login?password-reset=1');
  redirect('/panel?welcome=password-reset');
}

/** After a password reset: only the new session survives, and all passkeys are removed (the customer is told). */
async function lockOutEveryoneElse(payload: Awaited<ReturnType<typeof getPayloadClient>>, customerId: number, keepToken: string | undefined) {
  const sid = keepToken ? (JSON.parse(Buffer.from(keepToken.split('.')[1] ?? '', 'base64url').toString('utf8')) as { sid?: string }).sid : undefined;
  const raw = (await payload.db.findOne({ collection: 'customers', where: { id: { equals: customerId } } })) as { sessions?: { id: string }[] } | null;
  if (raw?.sessions) await payload.db.updateOne({ collection: 'customers', id: customerId, data: { sessions: raw.sessions.filter((x) => x.id === sid) }, returning: false });
  // Google / GitHub / LinkedIn connected to the account are other ways in too: disconnected as well (reconnect in Settings)
  const unlinked = await unlinkAllProviders(payload, customerId);
  if (unlinked.length) await audit(payload, { action: 'auth.social_removed_on_reset', actorType: 'system', entity: 'customers', entityId: String(customerId), meta: { providers: unlinked } });
  const { totalDocs } = await payload.count({ collection: 'passkeys', where: { customer: { equals: customerId } }, overrideAccess: true });
  if (totalDocs) {
    await payload.delete({ collection: 'passkeys', where: { customer: { equals: customerId } }, overrideAccess: true });
    await audit(payload, { action: 'auth.passkeys_removed_on_reset', actorType: 'system', entity: 'customers', entityId: String(customerId), meta: { removed: totalDocs } });
  }
}

/* ---------------- Settings ---------------- */
export async function updateProfile(_: FormState, fd: FormData): Promise<FormState> {
  const customer = await getCustomer();
  if (!customer) redirect('/panel/login');
  const name = str(fd, 'name');
  if (!name) return { errors: { name: 'Enter your name.' }, values: { name } };
  const payload = await getPayloadClient();
  await payload.update({ collection: 'customers', id: customer.id, data: { name }, user: customer, overrideAccess: false });
  return { ok: true, message: 'Profile saved.', values: { name } };
}

export async function updateOrganisation(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requirePanel();
  const values = {
    name: str(fd, 'name'), billingEmail: str(fd, 'billingEmail').toLowerCase(), line1: str(fd, 'line1'), line2: str(fd, 'line2'),
    city: str(fd, 'city'), postalCode: str(fd, 'postalCode'), country: str(fd, 'country').toUpperCase(), taxId: str(fd, 'taxId'),
  };
  if (!['owner', 'billing'].includes(ctx.role)) return { message: 'Only owners and billing members can change these details.', values };
  const errors: Record<string, string> = {};
  if (!values.name) errors.name = 'Enter a name.';
  if (values.billingEmail && !EMAIL_RE.test(values.billingEmail)) errors.billingEmail = 'Enter a valid email address.';
  if (values.country && !/^[A-Z]{2}$/.test(values.country)) errors.country = 'Use a two-letter code, e.g. GB.';
  if (Object.keys(errors).length) return { errors, values };

  const payload = await getPayloadClient();
  await payload.update({
    collection: 'organisations',
    id: ctx.organisation.id,
    user: ctx.customer,
    overrideAccess: false, // access rules re-check the member's role
    data: {
      name: values.name,
      billingEmail: values.billingEmail || null,
      taxId: values.taxId || null,
      billingAddress: { line1: values.line1, line2: values.line2, city: values.city, postalCode: values.postalCode, country: values.country },
    },
  });
  return { ok: true, message: 'Organisation details saved.', values };
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const customer = await getCustomer();
  if (!customer) redirect('/panel/login');
  const current = String(fd.get('current') ?? '');
  const password = String(fd.get('password') ?? '');
  const errors: Record<string, string> = {};
  if (!current) errors.current = 'Enter your current password.';
  const pwErr = passwordProblem(password);
  if (pwErr) errors.password = pwErr;
  else if (password === current) errors.password = 'Choose a password you haven’t used here.';
  if (Object.keys(errors).length) return { errors };

  const payload = await getPayloadClient();
  try {
    await payload.login({ collection: 'customers', data: { email: customer.email, password: current }, context: { twoFactorDone: true } }); // already signed in (both steps)
  } catch {
    return { errors: { current: 'That isn’t your current password.' } };
  }
  await payload.update({ collection: 'customers', id: customer.id, data: { password }, user: customer, overrideAccess: false, context: { passwordChange: true } });
  // Fresh session after a password change
  const result = await payload.login({ collection: 'customers', data: { email: customer.email, password }, context: { twoFactorDone: true } });
  if (result.token) await setSessionCookie(result.token);
  await audit(payload, { action: 'auth.password_changed', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'customers', entityId: String(customer.id), ...(await requestMeta()) });
  // Tell the account owner, so a change they didn't make is noticed
  const { layout } = await import('@/cms/emails');
  await payload.sendEmail({ to: customer.email, subject: 'Your RemoteGeeks password was changed', html: layout('Your password was changed', '<p>The password for your RemoteGeeks account was just changed. If this was you, there’s nothing to do.</p><p>If it wasn’t, reset your password now and contact us.</p>', { label: 'Reset password', href: `${process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'}/panel/forgot-password` }) }).catch((err: unknown) => payload.logger.warn({ err }, 'password-changed email not sent'));
  return { ok: true, message: 'Password changed.' };
}
