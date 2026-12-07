'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { hit, TOO_MANY } from '@/lib/rate-limit';
import { audit } from '@/cms/audit';
import { getStripe, isStripeConfigured } from '@/lib/billing/stripe';
import { chargeSeatChange, seatPaymentError, undoSeatChange, type SeatChange } from '@/lib/billing/seats';
import { startOrderPayment } from '@/lib/orders/checkout';
import { isValidDomain } from '@/lib/domains/names';
import { friendly, readContact, reference } from "@/lib/orders/forms";
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { getEmailProvider, supplierLogger } from '@/lib/suppliers';
import { SupplierError } from '@/lib/suppliers/types';
import { addVerificationTxt, applyDnsSetup, emailSetup, type SetupSnapshot } from './setup';

const canBuy = (role: string) => role === 'owner' || role === 'billing';
const canManage = (role: string) => role === 'owner' || role === 'developer';

// ---------------- Buying ----------------

export type EmailCheckoutState = { error?: string; fieldErrors?: Record<string, string>; redirectTo?: string };

export async function placeEmailOrder(_: EmailCheckoutState, fd: FormData): Promise<EmailCheckoutState> {
  const { customer, organisation, role } = await requirePanel();
  if (!canBuy(role)) return { error: 'Only owners and billing members can place orders.' };
  if (!hit('order', String(customer.id))) return { error: TOO_MANY };
  const errors: Record<string, string> = {};
  const payload = await getPayloadClient();

  const { docs: plans } = await payload.find({ collection: 'email-plans', where: { slug: { equals: String(fd.get('plan') ?? '') }, enabled: { equals: true } }, limit: 1, depth: 0, overrideAccess: true });
  const plan = plans[0];
  if (!plan || plan.priceMonthly == null) return { error: 'Please choose a plan.' };
  const interval = fd.get('interval') === 'year' && plan.priceYearly != null ? 'year' : 'month';
  const unit = interval === 'year' ? plan.priceYearly! : plan.priceMonthly;

  const domain = String(fd.get('domain') === '__other' ? fd.get('otherDomain') : fd.get('domain') ?? '').trim().toLowerCase().replace(/^www\./, '');
  if (!isValidDomain(domain)) errors.domain = 'Enter a domain like yourbrand.com';
  const seats = Math.floor(Number(fd.get('seats')));
  const min = plan.minMailboxes ?? 1;
  if (!(seats >= min && seats <= 300)) errors.seats = `Choose between ${min} and 300 mailboxes`;
  if (fd.get('terms') !== 'on') errors.terms = 'Please accept the terms to continue';

  // Contact details are only needed the first time (to create the account at our supplier)
  const needsContact = !organisation.supplier?.customerId;
  const contactResult = needsContact ? readContact(fd) : { contact: undefined, errors: {} };
  Object.assign(errors, contactResult.errors);
  if (Object.keys(errors).length) return { fieldErrors: errors };

  // One email plan per domain
  const { totalDocs } = await payload.count({ collection: 'services', where: { product: { equals: 'email' }, domain: { equals: domain }, status: { not_equals: 'cancelled' } }, overrideAccess: true });
  if (totalDocs) return { fieldErrors: { domain: `${domain} already has Premium Email. Add mailboxes to the existing plan instead.` } };
  const provider = await getEmailProvider(payload);
  if (!provider) return { error: 'Premium Email orders are temporarily unavailable. Please try again soon.' };
  try {
    if (await provider.findOrder(domain)) return { fieldErrors: { domain: `${domain} already has Titan email set up elsewhere. Contact support to move it.` } };
  } catch (err) { return { error: friendly(err) }; }

  const total = Math.round(unit * seats * 100) / 100;
  const order = await payload.create({ collection: 'orders', overrideAccess: true, depth: 0, data: { reference: reference(), organisation: organisation.id, customer: customer.id, total, status: 'awaiting_payment' } });
  await payload.create({
    collection: 'order-items', overrideAccess: true, depth: 0, context: { skipAudit: true },
    data: {
      order: order.id, organisation: organisation.id, kind: 'email_new', label: domain, quantity: seats, years: 1, amount: total, status: 'awaiting_payment',
      details: { emailPlanId: plan.id, providerPlanId: plan.providerPlanId ?? undefined, planName: plan.name, interval, ...(contactResult.contact ? { contact: contactResult.contact } : {}) },
    },
  });
  await audit(payload, { action: 'orders.placed', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'orders', entityId: String(order.id), meta: { total, email: domain, seats, interval } });

  const { docs: created } = await payload.find({ collection: 'order-items', where: { order: { equals: order.id } }, limit: 5, depth: 0, overrideAccess: true });
  const started = await startOrderPayment(payload, order, created, organisation, await currentOrigin());
  return 'url' in started ? { redirectTo: started.url } : { error: started.error };
}

// ---------------- Managing ----------------

export type EmailManageState = { ok?: string; error?: string };

async function ownedService(domain: string, product: 'email' | 'workspace' = 'email') {
  const ctx = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'services', where: { product: { equals: product }, domain: { equals: domain.toLowerCase() }, organisation: { equals: ctx.organisation.id }, status: { not_equals: 'cancelled' } }, limit: 1, depth: 0, overrideAccess: true });
  const service = docs[0];
  if (!service) throw new Error('not found');
  const provider = await getEmailProvider(payload, supplierLogger(payload));
  return { ctx, payload, service, provider };
}

const done = (domain: string, ok: string): EmailManageState => { revalidatePath(`/panel/email/${domain}`); return { ok }; };
const log = async (ctx: Awaited<ReturnType<typeof requirePanel>>, action: string, domain: string, meta?: Record<string, unknown>) =>
  audit(await getPayloadClient(), { action, actorType: 'customer', actorId: String(ctx.customer.id), actorEmail: ctx.customer.email, entity: 'services', entityId: domain, meta });

const strongEnough = (p: string) => p.length >= 10 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);

export async function addMailbox(_: EmailManageState, fd: FormData): Promise<EmailManageState> {
  const domain = String(fd.get('domain'));
  const { ctx, service, provider } = await ownedService(domain);
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can manage mailboxes.' };
  if (!provider || !service.supplierOrderId) return { error: 'Email is temporarily unavailable.' };
  const localPart = String(fd.get('localPart') ?? '').trim().toLowerCase();
  const name = String(fd.get('name') ?? '').trim();
  const password = String(fd.get('password') ?? '');
  if (!/^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$/.test(localPart)) return { error: 'Use letters, numbers, dots, hyphens or underscores for the address.' };
  if (!name) return { error: 'Enter the person’s name.' };
  if (!strongEnough(password)) return { error: 'Use a password of at least 10 characters with upper and lower case letters and a number.' };
  try { await provider.createMailbox(service.supplierOrderId, domain, { localPart, name, password }); } catch (err) { return { error: friendly(err) }; }
  await log(ctx, 'email.mailbox_created', domain, { address: `${localPart}@${domain}` });
  return done(domain, `${localPart}@${domain} is ready. Share the password with them securely.`);
}

export async function removeMailbox(_: EmailManageState, fd: FormData): Promise<EmailManageState> {
  const domain = String(fd.get('domain'));
  const address = String(fd.get('address'));
  const { ctx, service, provider } = await ownedService(domain);
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can manage mailboxes.' };
  if (!provider || !service.supplierOrderId) return { error: 'Email is temporarily unavailable.' };
  if (fd.get('confirm') !== address) return { error: `Type ${address} to confirm. Its email will be deleted.` };
  try { await provider.deleteMailbox(service.supplierOrderId, domain, address); } catch (err) { return { error: friendly(err) }; }
  await log(ctx, 'email.mailbox_deleted', domain, { address });
  return done(domain, `${address} was deleted.`);
}

export async function resetMailboxPassword(_: EmailManageState, fd: FormData): Promise<EmailManageState> {
  const domain = String(fd.get('domain'));
  const address = String(fd.get('address'));
  const password = String(fd.get('password') ?? '');
  const { ctx, service, provider } = await ownedService(domain);
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can manage mailboxes.' };
  if (!provider || !service.supplierOrderId) return { error: 'Email is temporarily unavailable.' };
  if (!strongEnough(password)) return { error: 'Use at least 10 characters with upper and lower case letters and a number.' };
  try { await provider.resetPassword(service.supplierOrderId, domain, address, password); } catch (err) { return { error: friendly(err) }; }
  await log(ctx, 'email.password_reset', domain, { address });
  return done(domain, `Password changed for ${address}.`);
}

/** Change how many mailboxes the plan includes: Stripe subscription quantity (prorated) + supplier seats. */
export async function changeSeats(_: EmailManageState, fd: FormData): Promise<EmailManageState> {
  const domain = String(fd.get('domain'));
  const seats = Math.floor(Number(fd.get('seats')));
  const { ctx, payload, service, provider } = await ownedService(domain);
  if (!canBuy(ctx.role)) return { error: 'Only owners and billing members can change the number of mailboxes.' };
  if (!provider || !service.supplierOrderId) return { error: 'Email is temporarily unavailable.' };
  const plan = service.emailPlan ? await payload.findByID({ collection: 'email-plans', id: service.emailPlan as number, depth: 0, overrideAccess: true }) : null;
  const min = plan?.minMailboxes ?? 1;
  if (!(seats >= min && seats <= 300)) return { error: `Choose between ${min} and 300 mailboxes.` };
  if (seats === service.quantity) return { ok: 'No change.' };
  if (provider.manageMailboxes) {
    const used = (await provider.listMailboxes(service.supplierOrderId, domain)).length;
    if (seats < used) return { error: `${used} mailboxes are in use. Delete some before going down to ${seats}.` };
  }

  // Stripe first (prorated), then the supplier; undo Stripe if the supplier refuses
  // Paid first: more seats are invoiced and charged now (nothing is bought if the card fails); fewer seats credit the
  // next invoice. If the supplier then refuses, the change is reversed and anything charged is credited.
  let change: SeatChange = null;
  if (service.stripeSubscriptionId && isStripeConfigured()) {
    try { change = await chargeSeatChange(getStripe(), service.stripeSubscriptionId, seats, service.quantity ?? 1); }
    catch (err) { console.error('[billing] seat change payment failed', err); return { error: seatPaymentError(err) }; }
  }
  try {
    await provider.setSeats(service.supplierOrderId, seats);
  } catch (err) {
    await undoSeatChange(getStripe(), change).catch((e) => console.error('[billing] seat change undo failed', service.id, e));
    return { error: err instanceof SupplierError && err.kind === 'fatal' ? err.message : friendly(err) };
  }
  await payload.update({ collection: 'services', id: service.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { quantity: seats } });
  await log(ctx, 'email.seats_changed', domain, { from: service.quantity, to: seats });
  return done(domain, seats > (service.quantity ?? 0) ? change ? `You now have ${seats} mailboxes. The difference was charged to your card.` : `You now have ${seats} mailboxes.` : `You now have ${seats} mailboxes. Unused time is credited to your next invoice.`);
}

export async function openEmailAdmin(domain: string): Promise<{ url?: string; error?: string }> {
  const { ctx, service, provider } = await ownedService(domain);
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can open the email admin.' };
  if (!provider || !service.supplierOrderId) return { error: 'Email is temporarily unavailable.' };
  try {
    const url = await provider.adminLoginUrl(service.supplierOrderId);
    if (url) await log(ctx, 'email.admin_opened', domain);
    return url ? { url } : { error: 'One-click sign-in isn’t available right now. Try again in a minute or contact support.' };
  } catch (err) { return { error: friendly(err) }; }
}

// ---------------- DNS ----------------

/** For the dashboard: where DNS lives and what's verified (cached for 5 minutes). */
export async function loadEmailSetup(domain: string, product: 'email' | 'workspace' = 'email'): Promise<SetupSnapshot> {
  const { payload, service } = await ownedService(domain, product);
  const stored = service.emailSetup?.lastCheck as SetupSnapshot | undefined;
  if (stored?.detection) {
    // Show the last result instantly; refresh it after the response if it's over 5 minutes old
    const age = service.emailSetup?.checkedAt ? Date.now() - new Date(service.emailSetup.checkedAt).getTime() : Infinity;
    if (age > 5 * 60_000) after(() => emailSetup(payload, service, { force: true }).then(() => undefined).catch(() => undefined));
    return stored;
  }
  return emailSetup(payload, service);
}

export type DnsActionState = EmailManageState & { needsMxConfirm?: string[] };

/** "Scan DNS again": fresh lookups of the nameservers, MX, SPF, DKIM and DMARC. */
const productOf = (fd: FormData) => (fd.get('product') === 'workspace' ? 'workspace' : 'email') as 'email' | 'workspace';
const pagePath = (product: 'email' | 'workspace', domain: string) => (product === 'workspace' ? `/panel/workspace/${domain}` : `/panel/email/${domain}`);

export async function scanDnsNow(_: DnsActionState, fd: FormData): Promise<DnsActionState> {
  const domain = String(fd.get('domain'));
  const product = productOf(fd);
  const { payload, service } = await ownedService(domain, product);
  if (!hit('dnsscan', String(service.id))) return { error: 'You’ve checked a lot just now. DNS changes take a few minutes — try again shortly.' };
  const snap = await emailSetup(payload, service, { force: true });
  revalidatePath(pagePath(product, domain));
  if (snap.error) return { error: snap.error };
  return { ok: snap.stage === 'ready' ? 'Everything checks out — your email is ready.' : snap.stage === 'dns_saved' ? 'Your records are saved. They haven’t reached every DNS server yet — we’ll keep checking.' : 'Scan complete. Some records still need adding.' };
}

/** "Add DNS records": configure the domain's DNS where we're authorised (RemoteGeeks DNS or a connected Cloudflare). */
export async function configureDns(_: DnsActionState, fd: FormData): Promise<DnsActionState> {
  const domain = String(fd.get('domain'));
  const product = productOf(fd);
  const { ctx, payload, service } = await ownedService(domain, product);
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can change DNS.' };
  if (!hit('dnsfix', String(service.id))) return { error: TOO_MANY };
  const r = await applyDnsSetup(payload, service, { replaceMx: fd.get('replaceMx') === 'on', actor: { id: String(ctx.customer.id), email: ctx.customer.email } });
  revalidatePath(pagePath(product, domain));
  if (!r.ok) return { error: r.error, needsMxConfirm: r.needsMxConfirm };
  const parts = [r.added && `${r.added} record${r.added === 1 ? '' : 's'} added`, r.updated && 'SPF updated to include us', r.removed && `${r.removed} old mail server${r.removed === 1 ? '' : 's'} removed`].filter(Boolean);
  return { ok: `${parts.length ? parts.join(', ') : 'Nothing needed changing'}. DNS can take a few minutes to update everywhere — we’ll keep checking.` };
}

/** Embeddable Titan admin (mailbox management) for the portal's Manage Mailboxes page. */
export async function emailAdminEmbed(domain: string): Promise<{ url?: string; error?: string }> {
  const { ctx, service, provider } = await ownedService(domain);
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can manage mailboxes.' };
  if (!provider || !service.supplierOrderId || !provider.adminEmbedUrl) return { error: 'Mailbox management isn’t available right now.' };
  try {
    const url = await provider.adminEmbedUrl(service.supplierOrderId);
    if (url) await log(ctx, 'email.admin_opened', domain, { embedded: true });
    return url ? { url } : { error: 'Mailbox management isn’t available right now.' };
  } catch (err) { return { error: friendly(err) }; }
}

/** Google Workspace: add Google's ownership TXT record for the customer (RemoteGeeks DNS / connected Cloudflare). */
export async function addGoogleVerification(_: DnsActionState, fd: FormData): Promise<DnsActionState> {
  const domain = String(fd.get('domain'));
  const { ctx, payload, service } = await ownedService(domain, 'workspace');
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can change DNS.' };
  if (!hit('dnsfix', String(service.id))) return { error: TOO_MANY };
  const r = await addVerificationTxt(payload, service, String(fd.get('value') ?? ''), { id: String(ctx.customer.id), email: ctx.customer.email });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/panel/workspace/${domain}`);
  return { ok: 'Verification record added. Go back to Google Admin and press “Verify” — it can take a few minutes.' };
}
