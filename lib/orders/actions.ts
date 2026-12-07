'use server';

import { audit } from '@/cms/audit';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { tldOf } from '@/lib/domains/names';
import { startOrderPayment } from './checkout';
import { reference } from './forms';

const canPay = (role: string) => role === 'owner' || role === 'billing';
const UNPAID_ORDER_DAYS = 7;

/** "Pay now" on an unpaid order (e.g. a renewal whose card was declined). */
export async function payOrder(ref: string): Promise<{ url?: string; error?: string }> {
  const { organisation, role } = await requirePanel();
  if (!canPay(role)) return { error: 'Only owners and billing members can pay.' };
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'orders', where: { reference: { equals: ref }, organisation: { equals: organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  const order = docs[0];
  if (!order) return { error: 'Order not found.' };
  if (order.paidAt || order.status !== 'awaiting_payment') return { error: 'This order is already paid.' };
  // Old unpaid orders aren't paid as they are: prices, availability and ownership may have changed since
  if (Date.now() - new Date(order.createdAt).getTime() > UNPAID_ORDER_DAYS * 86_400_000 && order.staffNotes !== 'Automatic renewal') {
    await payload.update({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0, data: { status: 'cancelled', staffNotes: `${order.staffNotes ? `${order.staffNotes}\n` : ''}Expired unpaid after ${UNPAID_ORDER_DAYS} days.` } });
    const { docs: stale } = await payload.find({ collection: 'order-items', where: { order: { equals: order.id }, status: { equals: 'awaiting_payment' } }, limit: 20, depth: 0, overrideAccess: true });
    for (const i of stale) await payload.update({ collection: 'order-items', id: i.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { status: 'cancelled' } });
    return { error: `This order is more than ${UNPAID_ORDER_DAYS} days old and has expired. Please place it again so prices and availability are checked.` };
  }
  const { docs: items } = await payload.find({ collection: 'order-items', where: { order: { equals: order.id }, status: { equals: 'awaiting_payment' } }, sort: 'id', limit: 20, depth: 0, overrideAccess: true });
  if (!items.length) return { error: 'Nothing left to pay on this order.' };
  const started = await startOrderPayment(payload, order, items, organisation, await currentOrigin());
  return 'url' in started ? { url: started.url } : { error: started.error };
}

/** Renew a domain now, for 1–10 years (customers who don't want to wait for auto-renew). */
export async function renewDomainNow(name: string, years: number): Promise<{ url?: string; error?: string }> {
  const { customer, organisation, role } = await requirePanel();
  if (!canPay(role)) return { error: 'Only owners and billing members can renew.' };
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: name.toLowerCase() }, organisation: { equals: organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  const domain = docs[0];
  if (!domain || !['active', 'expired'].includes(domain.status)) return { error: 'This domain can’t be renewed right now.' };
  const { docs: tlds } = await payload.find({ collection: 'tlds', where: { extension: { equals: tldOf(domain.name) } }, limit: 1, depth: 0, overrideAccess: true });
  const tld = tlds[0];
  if (tld?.priceRenew == null) return { error: 'Renewal pricing isn’t available for this extension. Please contact support.' };
  const y = Math.min(tld.maxYears ?? 10, Math.max(1, Math.floor(years)));

  // Don't stack renewals: reuse an unpaid one if there is one
  const { docs: open } = await payload.find({ collection: 'order-items', where: { kind: { equals: 'domain_renew' }, label: { equals: domain.name }, status: { in: ['awaiting_payment', 'paid', 'provisioning', 'waiting_funds', 'waiting_supplier', 'waiting_customer'] } }, limit: 1, depth: 0, overrideAccess: true });
  if (open[0] && open[0].status !== 'awaiting_payment') return { error: 'A renewal is already being processed for this domain.' };
  if (open[0]) {
    const o = await payload.findByID({ collection: 'orders', id: open[0].order as number, depth: 0, overrideAccess: true });
    if (open[0].years === y) return payOrder(o.reference);
    if (o.stripeCheckoutSessionId) {
      const { getStripe, isStripeConfigured } = await import('@/lib/billing/stripe');
      if (isStripeConfigured()) await getStripe().checkout.sessions.expire(o.stripeCheckoutSessionId).catch(() => {});
    }
    await payload.update({ collection: 'order-items', id: open[0].id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { status: 'cancelled' } });
    await payload.update({ collection: 'orders', id: o.id, overrideAccess: true, depth: 0, data: { status: 'cancelled' } });
  }

  const amount = Math.round(tld.priceRenew * y * 100) / 100;
  const order = await payload.create({ collection: 'orders', overrideAccess: true, depth: 0, data: { reference: reference(), organisation: organisation.id, customer: customer.id, total: amount, status: 'awaiting_payment' } });
  const item = await payload.create({
    collection: 'order-items', overrideAccess: true, depth: 0, context: { skipAudit: true },
    data: { order: order.id, organisation: organisation.id, kind: 'domain_renew', label: domain.name, years: y, amount, status: 'awaiting_payment', domain: domain.id, details: { domainId: domain.id, priorExpiry: domain.expiresAt ?? undefined } },
  });
  await audit(payload, { action: 'orders.placed', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'orders', entityId: String(order.id), meta: { renew: domain.name, years: y, amount } });
  const started = await startOrderPayment(payload, order, [item], organisation, await currentOrigin());
  return 'url' in started ? { url: started.url } : { error: started.error };
}
