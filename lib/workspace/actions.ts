'use server';

import { revalidatePath } from 'next/cache';
import { hit, TOO_MANY } from '@/lib/rate-limit';
import { audit } from '@/cms/audit';
import { getStripe, isStripeConfigured } from '@/lib/billing/stripe';
import { chargeSeatChange, seatPaymentError, undoSeatChange, type SeatChange } from '@/lib/billing/seats';
import { startOrderPayment } from '@/lib/orders/checkout';
import { isValidDomain } from '@/lib/domains/names';
import { friendly, readContact, reference } from '@/lib/orders/forms';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { getWorkspaceProvider, supplierLogger } from '@/lib/suppliers';
import { SupplierError } from '@/lib/suppliers/types';

/**
 * Google Workspace in the portal: buying (through the same order engine and Stripe checkout as every
 * other product) and managing seats. Users, passwords and groups are managed in Google's Admin console.
 */
const canBuy = (role: string) => role === 'owner' || role === 'billing';
const canManage = (role: string) => role === 'owner' || role === 'developer';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type WorkspaceCheckoutState = { error?: string; fieldErrors?: Record<string, string>; redirectTo?: string };

export async function placeWorkspaceOrder(_: WorkspaceCheckoutState, fd: FormData): Promise<WorkspaceCheckoutState> {
  const { customer, organisation, role } = await requirePanel();
  if (!canBuy(role)) return { error: 'Only owners and billing members can place orders.' };
  if (!hit('order', String(customer.id))) return { error: TOO_MANY };
  const errors: Record<string, string> = {};
  const payload = await getPayloadClient();

  const { docs: plans } = await payload.find({ collection: 'email-plans', where: { and: [{ slug: { equals: String(fd.get('plan') ?? '') } }, { enabled: { equals: true } }, { family: { equals: 'google' } }] }, limit: 1, depth: 0, overrideAccess: true });
  const plan = plans[0];
  if (!plan || plan.priceMonthly == null) return { error: 'Please choose a plan.' };
  if (plan.contactSales) return { error: `${plan.name} is arranged with our sales team — please contact us.` };
  const interval = fd.get('interval') === 'year' && plan.priceYearly != null ? 'year' : 'month';
  // Monthly intro offer (e.g. 10% off for 12 months): the first payment is at the intro price
  const intro = interval === 'month' && plan.introPercent && plan.introPercent > 0 && plan.introMonths ? { percent: plan.introPercent, months: plan.introMonths } : null;
  const regularUnit = interval === 'year' ? plan.priceYearly! : plan.priceMonthly;
  const unit = intro ? Math.round(regularUnit * (1 - intro.percent / 100) * 100) / 100 : regularUnit;

  const domain = String(fd.get('domain') === '__other' ? fd.get('otherDomain') : fd.get('domain') ?? '').trim().toLowerCase().replace(/^www\./, '');
  if (!isValidDomain(domain)) errors.domain = 'Enter a domain like yourbrand.com';
  const seats = Math.floor(Number(fd.get('seats')));
  const min = plan.minMailboxes ?? 1;
  if (!(seats >= min && seats <= 300)) errors.seats = `Choose between ${min} and 300 users`;

  // The Google Workspace administrator (signs in to admin.google.com to create the other users)
  const adminUser = String(fd.get('adminUser') ?? '').trim().toLowerCase();
  const firstName = String(fd.get('firstName') ?? '').trim();
  const lastName = String(fd.get('lastName') ?? '').trim();
  const alternateEmail = String(fd.get('alternateEmail') ?? '').trim().toLowerCase();
  if (!/^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$/.test(adminUser)) errors.adminUser = 'Use letters, numbers, dots or hyphens, e.g. admin or your name';
  if (firstName.length < 1) errors.firstName = 'Enter a first name';
  if (lastName.length < 1) errors.lastName = 'Enter a last name';
  if (!EMAIL_RE.test(alternateEmail)) errors.alternateEmail = 'Enter an email address you can already receive (we send the sign-in details there)';
  else if (domain && alternateEmail.endsWith(`@${domain}`)) errors.alternateEmail = 'Use an address outside this domain — its mailboxes don’t exist yet';
  if (fd.get('terms') !== 'on') errors.terms = 'Please accept the terms to continue';

  const needsContact = !organisation.supplier?.customerId;
  const contactResult = needsContact ? readContact(fd) : { contact: undefined, errors: {} };
  Object.assign(errors, contactResult.errors);
  if (Object.keys(errors).length) return { fieldErrors: errors };

  // One Google Workspace per domain
  const { totalDocs } = await payload.count({ collection: 'services', where: { product: { equals: 'workspace' }, domain: { equals: domain }, status: { not_equals: 'cancelled' } }, overrideAccess: true });
  if (totalDocs) return { fieldErrors: { domain: `${domain} already has Google Workspace. Add users to the existing subscription instead.` } };
  const provider = await getWorkspaceProvider(payload);
  if (!provider) return { error: 'Google Workspace orders are temporarily unavailable. Please try again soon.' };
  try {
    if (await provider.findOrder(domain)) return { fieldErrors: { domain: `${domain} already has Google Workspace with another provider. Contact support to transfer it to us.` } };
  } catch (err) { return { error: friendly(err) }; }

  const contactName = contactResult.contact?.name ?? `${firstName} ${lastName}`;
  const admin = { email: `${adminUser}@${domain}`, firstName, lastName, alternateEmail, name: contactName, company: contactResult.contact?.company || organisation.name, zip: contactResult.contact?.zipcode || organisation.billingAddress?.postalCode || '00000' };
  const total = Math.round(unit * seats * 100) / 100;
  const order = await payload.create({ collection: 'orders', overrideAccess: true, depth: 0, data: { reference: reference(), organisation: organisation.id, customer: customer.id, total, status: 'awaiting_payment' } });
  await payload.create({
    collection: 'order-items', overrideAccess: true, depth: 0, context: { skipAudit: true },
    data: {
      order: order.id, organisation: organisation.id, kind: 'workspace_new', label: domain, quantity: seats, years: 1, amount: total, status: 'awaiting_payment',
      details: { emailPlanId: plan.id, providerPlanId: plan.providerPlanId ?? undefined, planName: plan.name, interval, admin, regularUnit, ...(intro ? { intro } : {}), ...(contactResult.contact ? { contact: contactResult.contact } : {}) },
    },
  });
  await audit(payload, { action: 'orders.placed', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'orders', entityId: String(order.id), meta: { total, workspace: domain, seats, interval, plan: plan.name } });

  const { docs: created } = await payload.find({ collection: 'order-items', where: { order: { equals: order.id } }, limit: 5, depth: 0, overrideAccess: true });
  const started = await startOrderPayment(payload, order, created, organisation, await currentOrigin());
  return 'url' in started ? { redirectTo: started.url } : { error: started.error };
}

// ---------------- Managing ----------------

export type WorkspaceManageState = { ok?: string; error?: string };

async function ownedWorkspace(domain: string) {
  const ctx = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'services', where: { product: { equals: 'workspace' }, domain: { equals: domain.toLowerCase() }, organisation: { equals: ctx.organisation.id }, status: { not_equals: 'cancelled' } }, limit: 1, depth: 0, overrideAccess: true });
  const service = docs[0];
  if (!service) throw new Error('not found');
  const provider = await getWorkspaceProvider(payload, supplierLogger(payload));
  return { ctx, payload, service, provider };
}

/** Purchased seats and the users actually created in Google (never confused). */
export async function workspaceStatus(domain: string): Promise<{ seats: number; usedAccounts: number | null; status: string | null; expiresAt: string | null; error?: string }> {
  const { service, provider } = await ownedWorkspace(domain);
  if (!provider || !service.supplierOrderId) return { seats: service.quantity ?? 1, usedAccounts: null, status: null, expiresAt: service.currentPeriodEnd ?? null, error: 'Still being set up' };
  try {
    const d = await provider.details(service.supplierOrderId, domain);
    return { seats: d.seats || service.quantity || 1, usedAccounts: d.usedAccounts ?? null, status: d.supplierStatus, expiresAt: d.expiresAt };
  } catch (err) {
    return { seats: service.quantity ?? 1, usedAccounts: null, status: null, expiresAt: service.currentPeriodEnd ?? null, error: friendly(err) };
  }
}

/** Change the number of users: Stripe subscription quantity (prorated) and ResellerClub seats together. */
export async function changeWorkspaceSeats(_: WorkspaceManageState, fd: FormData): Promise<WorkspaceManageState> {
  const domain = String(fd.get('domain'));
  const seats = Math.floor(Number(fd.get('seats')));
  const { ctx, payload, service, provider } = await ownedWorkspace(domain);
  if (!canBuy(ctx.role)) return { error: 'Only owners and billing members can change the number of users.' };
  if (!provider || !service.supplierOrderId) return { error: 'Google Workspace is still being set up.' };
  const plan = service.emailPlan ? await payload.findByID({ collection: 'email-plans', id: service.emailPlan as number, depth: 0, overrideAccess: true }) : null;
  const min = plan?.minMailboxes ?? 1;
  if (!(seats >= min && seats <= 300)) return { error: `Choose between ${min} and 300 users.` };
  if (seats === service.quantity) return { ok: 'No change.' };
  if (seats < (service.quantity ?? 0) && service.interval === 'year') return { error: 'Google only allows removing users on monthly plans. Annual plans can add users only.' };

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
  await audit(payload, { action: 'workspace.seats_changed', actorType: 'customer', actorId: String(ctx.customer.id), actorEmail: ctx.customer.email, entity: 'services', entityId: String(service.id), meta: { domain, from: service.quantity, to: seats } });
  revalidatePath(`/panel/workspace/${domain}`);
  return { ok: seats > (service.quantity ?? 0) ? change ? `You now have ${seats} users. The difference was charged to your card.` : `You now have ${seats} users.` : `You now have ${seats} users.` };
}
