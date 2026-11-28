import type { Payload } from 'payload';
import type { EmailPlan, OrderItem, Tld } from '@/cms/payload-types';

/**
 * Numbers for the admin dashboard. Revenue is what customers paid (refunds taken off); supplier cost is
 * estimated from today's ResellerClub costs in Pricing, so profit is an estimate too.
 */
const DAY = 86_400_000;
const round = (n: number) => Math.round(n * 100) / 100;
const monthStart = (d: Date, offset = 0) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));

function estimateCost(i: OrderItem, tlds: Map<string, Tld>, plans: Map<number, EmailPlan>) {
  const years = i.years ?? 1;
  if (i.kind.startsWith('domain')) {
    const t = tlds.get(`.${i.label.slice(i.label.indexOf('.') + 1)}`);
    if (!t) return null;
    if (i.kind === 'domain_register') return t.costRegister != null ? t.costRegister + (t.costRenew ?? t.costRegister) * (years - 1) : null;
    if (i.kind === 'domain_transfer') return t.costTransfer ?? t.costRenew ?? null;
    return t.costRenew != null ? t.costRenew * years : null;
  }
  const d = (i.details ?? {}) as { emailPlanId?: number; interval?: string; months?: number };
  const plan = d.emailPlanId ? plans.get(d.emailPlanId) : null;
  const yearly = d.interval === 'year' || d.months === 12;
  const unit = yearly ? plan?.costYearly : plan?.costMonthly;
  return unit != null ? unit * (i.quantity ?? 1) : null;
}

export async function dashboardStats(payload: Payload) {
  const now = new Date();
  const from = monthStart(now, -5);
  const o = { overrideAccess: true, depth: 0 } as const;

  const [{ docs: paidOrders }, { docs: tldDocs }, { docs: planDocs }] = await Promise.all([
    payload.find({ collection: 'orders', where: { paidAt: { greater_than_equal: from.toISOString() } }, limit: 10000, ...o }),
    payload.find({ collection: 'tlds', limit: 5000, ...o }),
    payload.find({ collection: 'email-plans', limit: 200, ...o }),
  ]);
  const tlds = new Map(tldDocs.map((t) => [t.extension, t]));
  const plans = new Map(planDocs.map((p) => [p.id, p]));
  const orderIds = paidOrders.map((x) => x.id);
  const { docs: items } = orderIds.length
    ? await payload.find({ collection: 'order-items', where: { order: { in: orderIds }, status: { not_equals: 'cancelled' } }, limit: 20000, ...o })
    : { docs: [] as OrderItem[] };

  // Revenue, refunds and estimated cost per month (last 6 months)
  const months = Array.from({ length: 6 }, (_, k) => {
    const start = monthStart(now, k - 5);
    return { key: start.toISOString().slice(0, 7), label: start.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }), revenue: 0, cost: 0, refunds: 0, orders: 0, unknownCost: 0 };
  });
  const byMonth = new Map(months.map((m) => [m.key, m]));
  const orderMonth = new Map(paidOrders.map((x) => [x.id, x.paidAt!.slice(0, 7)]));
  const test = new Set(paidOrders.filter((x) => x.staffNotes?.startsWith('Test')).map((x) => x.id));
  for (const x of paidOrders) { const m = byMonth.get(x.paidAt!.slice(0, 7)); if (m) m.orders++; }
  for (const i of items) {
    const m = byMonth.get(orderMonth.get(i.order as number) ?? '');
    if (!m) continue;
    const refunded = i.refund?.refundedAmount ?? 0;
    m.revenue += i.amount;
    m.refunds += refunded;
    if (i.status === 'refunded' && refunded >= i.amount) continue; // fully refunded: nothing bought (or bought back)
    const c = estimateCost(i, tlds, plans);
    if (c == null) m.unknownCost++; else m.cost += c;
  }
  for (const m of months) { m.revenue = round(m.revenue); m.refunds = round(m.refunds); m.cost = round(m.cost); }
  const thisMonth = months[5];
  const lastMonth = months[4];
  const net = (m: (typeof months)[number]) => round(m.revenue - m.refunds);

  // Active services and customers
  const [services, newOrgs, domainsTotal] = await Promise.all([
    payload.find({ collection: 'services', where: { status: { in: ['active', 'past_due', 'provisioning'] } }, limit: 20000, ...o }),
    payload.count({ collection: 'organisations', where: { createdAt: { greater_than_equal: monthStart(now).toISOString() } }, overrideAccess: true }),
    payload.count({ collection: 'domains', where: { status: { equals: 'active' } }, overrideAccess: true }),
  ]);
  const byProduct = (p: string) => services.docs.filter((s) => s.product === p).length;
  const mailboxes = services.docs.filter((s) => s.product === 'email').reduce((n, s) => n + (s.quantity ?? 0), 0);

  // Renewals due in 30 days
  const in30 = new Date(Date.now() + 30 * DAY).toISOString();
  const { docs: dueDomains } = await payload.find({ collection: 'domains', where: { status: { equals: 'active' }, expiresAt: { less_than_equal: in30 } }, limit: 2000, ...o });
  let expected = 0;
  for (const d of dueDomains) if (d.autoRenew) expected += tlds.get(`.${d.name.slice(d.name.indexOf('.') + 1)}`)?.priceRenew ?? 0;
  const { docs: dueEmail } = await payload.find({ collection: 'services', where: { product: { equals: 'email' }, status: { equals: 'active' }, cancelAtPeriodEnd: { not_equals: true }, currentPeriodEnd: { less_than_equal: in30 } }, limit: 2000, depth: 1, overrideAccess: true });
  for (const s of dueEmail) { const p = typeof s.emailPlan === 'object' ? s.emailPlan : null; expected += ((s.interval === 'year' ? p?.priceYearly : p?.priceMonthly) ?? 0) * (s.quantity ?? 1); }

  // Needs attention
  const count = (collection: 'order-items' | 'orders' | 'tickets' | 'domains' | 'tlds' | 'email-plans', where: Record<string, unknown>) => payload.count({ collection, where: where as never, overrideAccess: true }).then((r) => r.totalDocs);
  const [failed, waitingFunds, waitingSupplier, unpaidRenewals, openTickets, oldTicket, noAutoRenew] = await Promise.all([
    count('order-items', { status: { equals: 'failed' } }),
    count('order-items', { status: { equals: 'waiting_funds' } }),
    count('order-items', { status: { equals: 'waiting_supplier' } }),
    count('orders', { status: { equals: 'awaiting_payment' }, staffNotes: { contains: 'renewal' } }),
    count('tickets', { status: { equals: 'open' } }),
    payload.find({ collection: 'tickets', where: { status: { equals: 'open' } }, sort: 'lastCustomerMessageAt', limit: 1, ...o }).then((r) => r.docs[0] ?? null),
    count('domains', { status: { equals: 'active' }, autoRenew: { equals: false }, expiresAt: { less_than_equal: new Date(Date.now() + 14 * DAY).toISOString() } }),
  ]);
  const settings = await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true });
  const pricing = await payload.findGlobal({ slug: 'pricing-settings', overrideAccess: true }) as { minMarginPercent?: number };
  const minMargin = (pricing.minMarginPercent ?? 15) / 100;
  const lowMargin = tldDocs.filter((t) => t.enabled && t.priceRegister && t.costRegister != null && (t.priceRegister - t.costRegister) / t.priceRegister < minMargin).length
    + planDocs.filter((p) => p.enabled && p.priceMonthly && p.costMonthly != null && (p.priceMonthly - p.costMonthly) / p.priceMonthly < minMargin).length;

  // Recent orders
  const { docs: recent } = await payload.find({ collection: 'orders', sort: '-createdAt', limit: 8, depth: 1, overrideAccess: true });

  return {
    months, thisMonth, lastMonth, netThis: net(thisMonth), netLast: net(lastMonth),
    profitThis: round(net(thisMonth) - thisMonth.cost), unknownCost: thisMonth.unknownCost,
    testOrders: [...test].length,
    services: { domains: domainsTotal.totalDocs, email: byProduct('email'), mailboxes, newOrgs: newOrgs.totalDocs },
    renewals: { domains: dueDomains.length, email: dueEmail.length, expected: round(expected) },
    attention: { failed, waitingFunds, waitingSupplier, unpaidRenewals, openTickets, oldestTicketAt: oldTicket?.lastCustomerMessageAt ?? null, noAutoRenew, lowMargin },
    supplier: { mode: settings.mode ?? 'off', balance: settings.balance ?? null, lowBalanceAlert: settings.lowBalanceAlert ?? null, balanceCheckedAt: settings.balanceCheckedAt ?? null, lastSync: settings.lastSync ?? null },
    recent,
  };
}

/**
 * Reconciliation: our records versus what should be true. Each check links to the list in the admin.
 */
export async function reconciliation(payload: Payload) {
  const now = new Date().toISOString();
  const stale = new Date(Date.now() - 2 * DAY).toISOString();
  const c = (collection: 'domains' | 'services' | 'order-items' | 'orders', where: Record<string, unknown>) => payload.count({ collection, where: where as never, overrideAccess: true }).then((r) => r.totalDocs);
  const [expiredButActive, notSynced, servicesNoDomain, paidNotStarted, stuck, emailNoSub] = await Promise.all([
    c('domains', { status: { equals: 'active' }, expiresAt: { less_than: now } }),
    c('domains', { status: { equals: 'active' }, or: [{ lastSyncedAt: { less_than: stale } }, { lastSyncedAt: { exists: false } }] }),
    c('services', { product: { equals: 'domain' }, status: { equals: 'active' }, domain: { exists: false } }),
    c('orders', { paidAt: { exists: true }, status: { equals: 'awaiting_payment' } }),
    c('order-items', { status: { in: ['provisioning', 'paid'] }, updatedAt: { less_than: new Date(Date.now() - 6 * 3_600_000).toISOString() } }),
    c('services', { product: { equals: 'email' }, status: { equals: 'active' }, stripeSubscriptionId: { exists: false } }),
  ]);
  return [
    { label: 'Active domains past their expiry date', count: expiredButActive, href: '/admin/collections/domains?where[status][equals]=active', fix: 'The nightly sync should correct these; check ResellerClub if they remain.' },
    { label: 'Active domains not synced in 48 hours', count: notSynced, href: '/admin/collections/domains?where[status][equals]=active', fix: 'Check Suppliers → ResellerClub is connected and the last sync succeeded.' },
    { label: 'Domain services with no domain name', count: servicesNoDomain, href: '/admin/collections/services?where[product][equals]=domain', fix: 'Link the service to its domain or cancel it.' },
    { label: 'Paid orders still marked awaiting payment', count: paidNotStarted, href: '/admin/collections/orders?where[status][equals]=awaiting_payment', fix: 'Open the order and set it to processing; the engine will pick it up.' },
    { label: 'Order items stuck for over 6 hours', count: stuck, href: '/admin/collections/order-items?where[status][in][0]=provisioning&where[status][in][1]=paid', fix: 'Look at the last error and the supplier log; use “Retry now”.' },
    { label: 'Email plans with no Stripe subscription', count: emailNoSub, href: '/admin/collections/services?where[product][equals]=email', fix: 'Expected in test mode. With Stripe live, these won’t renew automatically.' },
  ];
}
