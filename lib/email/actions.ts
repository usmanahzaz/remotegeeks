'use server';

import { revalidatePath } from 'next/cache';
import { audit } from '@/cms/audit';
import { ensureStripeCustomer } from '@/lib/billing/fulfil';
import { CURRENCY, getStripe, isStripeConfigured, toCents } from '@/lib/billing/stripe';
import { isValidDomain } from '@/lib/domains/names';
import { markOrderPaid } from '@/lib/orders/engine';
import { friendly, readContact, reference } from "@/lib/orders/forms";
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { getEmailProvider, getRegistrar, supplierLogger } from '@/lib/suppliers';
import { SupplierError } from '@/lib/suppliers/types';
import { checkEmailDns, type RecordCheck } from './dns';

const canBuy = (role: string) => role === 'owner' || role === 'billing';
const canManage = (role: string) => role === 'owner' || role === 'developer';

// ---------------- Buying ----------------

export type EmailCheckoutState = { error?: string; fieldErrors?: Record<string, string>; redirectTo?: string };

export async function placeEmailOrder(_: EmailCheckoutState, fd: FormData): Promise<EmailCheckoutState> {
  const { customer, organisation, role } = await requirePanel();
  if (!canBuy(role)) return { error: 'Only owners and billing members can place orders.' };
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
      details: { emailPlanId: plan.id, providerPlanId: plan.providerPlanId ?? undefined, interval, ...(contactResult.contact ? { contact: contactResult.contact } : {}) },
    },
  });
  await audit(payload, { action: 'orders.placed', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'orders', entityId: String(order.id), meta: { total, email: domain, seats, interval } });

  const orderUrl = `/panel/orders/${order.reference}`;
  if (isStripeConfigured()) {
    const origin = await currentOrigin();
    const session = await getStripe().checkout.sessions.create({
      mode: 'subscription',
      customer: await ensureStripeCustomer(payload, organisation),
      line_items: [{
        quantity: seats,
        price_data: { currency: CURRENCY, unit_amount: toCents(unit), recurring: { interval }, product_data: { name: `Premium Email — ${plan.name} (${domain})` } },
      }],
      metadata: { orderId: String(order.id), organisationId: String(organisation.id) },
      subscription_data: { metadata: { orderId: String(order.id), domain } },
      success_url: `${origin}${orderUrl}?paid=1`,
      cancel_url: `${origin}/panel/email/new?plan=${plan.slug}&cancelled=1`,
    });
    await payload.update({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0, data: { stripeCheckoutSessionId: session.id } });
    return { redirectTo: session.url! };
  }
  if (process.env.ALLOW_MOCK_SUPPLIER === 'true') {
    await markOrderPaid(payload, order.id);
    await payload.update({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0, data: { staffNotes: 'Test payment — no card was charged (Stripe not configured)' } });
    return { redirectTo: `${orderUrl}?paid=test` };
  }
  return { error: 'Online payments aren’t set up yet. Please contact us to complete this order.' };
}

// ---------------- Managing ----------------

export type EmailManageState = { ok?: string; error?: string };

async function ownedService(domain: string) {
  const ctx = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'services', where: { product: { equals: 'email' }, domain: { equals: domain.toLowerCase() }, organisation: { equals: ctx.organisation.id }, status: { not_equals: 'cancelled' } }, limit: 1, depth: 0, overrideAccess: true });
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
  let stripeItem: { id: string; quantity: number } | null = null;
  if (service.stripeSubscriptionId && isStripeConfigured()) {
    const sub = await getStripe().subscriptions.retrieve(service.stripeSubscriptionId);
    const item = sub.items.data[0];
    stripeItem = { id: item.id, quantity: item.quantity ?? service.quantity ?? 1 };
    await getStripe().subscriptionItems.update(item.id, { quantity: seats, proration_behavior: 'create_prorations' });
  }
  try {
    await provider.setSeats(service.supplierOrderId, seats);
  } catch (err) {
    if (stripeItem) await getStripe().subscriptionItems.update(stripeItem.id, { quantity: stripeItem.quantity, proration_behavior: 'none' }).catch(() => {});
    return { error: err instanceof SupplierError && err.kind === 'fatal' ? err.message : friendly(err) };
  }
  await payload.update({ collection: 'services', id: service.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { quantity: seats } });
  await log(ctx, 'email.seats_changed', domain, { from: service.quantity, to: seats });
  return done(domain, seats > (service.quantity ?? 0) ? `You now have ${seats} mailboxes. The difference is added to your next invoice.` : `You now have ${seats} mailboxes. Unused time is credited to your next invoice.`);
}

export async function openEmailAdmin(domain: string): Promise<{ url?: string; error?: string }> {
  const { ctx, service, provider } = await ownedService(domain);
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can open the email admin.' };
  if (!provider || !service.supplierOrderId) return { error: 'Email is temporarily unavailable.' };
  try {
    const url = await provider.adminLoginUrl(service.supplierOrderId);
    if (url) await log(ctx, 'email.admin_opened', domain);
    return url ? { url } : { error: 'One-click sign-in isn’t available. Sign in to the Titan admin with your admin mailbox.' };
  } catch (err) { return { error: friendly(err) }; }
}

// ---------------- DNS ----------------

export async function checkDns(domain: string): Promise<{ checks?: RecordCheck[]; ready?: boolean; canFix?: boolean; error?: string }> {
  const { payload, service, provider } = await ownedService(domain);
  if (!provider || !service.supplierOrderId) return { error: 'Email is temporarily unavailable.' };
  try {
    const required = await provider.requiredRecords(service.supplierOrderId, domain);
    const result = await checkEmailDns(domain, required);
    const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: domain }, organisation: { equals: service.organisation as number } }, limit: 1, depth: 0, overrideAccess: true });
    return { ...result, canFix: docs[0]?.dnsMode === 'supplier' && docs[0]?.status === 'active' };
  } catch (err) { return { error: friendly(err) }; }
}

/** Add the missing records for domains on RemoteGeeks DNS. Leaves existing records alone (except old MX). */
export async function fixDns(_: EmailManageState, fd: FormData): Promise<EmailManageState> {
  const domain = String(fd.get('domain'));
  const { ctx, payload, service, provider } = await ownedService(domain);
  if (!canManage(ctx.role)) return { error: 'Only owners and developers can change DNS.' };
  const check = await checkDns(domain);
  if (!check.checks || !check.canFix || !provider || !service.supplierOrderId) return { error: check.error ?? 'We can only fix DNS automatically for domains using RemoteGeeks DNS.' };
  const registrar = await getRegistrar(payload, supplierLogger(payload));
  if (!registrar) return { error: 'DNS is temporarily unavailable.' };
  const current = await registrar.registrar.listDns(domain);
  let added = 0;
  try {
    for (const c of check.checks.filter((x) => x.state === 'missing')) {
      await registrar.registrar.addDns(domain, { type: c.type === 'CNAME' ? 'CNAME' : c.type, host: c.host, value: c.value, ttl: 3600, priority: c.priority });
      added++;
    }
    // Old mail servers would steal incoming mail: remove MX records that aren't the provider's
    const wanted = new Set(check.checks.filter((x) => x.purpose === 'MX').map((x) => x.value.toLowerCase()));
    for (const r of current.filter((r) => r.type === 'MX' && r.host === '@' && !wanted.has(r.value.toLowerCase().replace(/\.$/, '')))) {
      await registrar.registrar.deleteDns(domain, r);
    }
  } catch (err) { return { error: friendly(err) }; }
  const spfConflict = check.checks.find((x) => x.purpose === 'SPF' && x.state === 'conflict');
  await log(ctx, 'email.dns_fixed', domain, { added });
  return done(domain, `${added} record${added === 1 ? '' : 's'} added.${spfConflict ? ' Your existing SPF record needs Titan added by hand — see below.' : ''} DNS changes can take up to an hour to show.`);
}

