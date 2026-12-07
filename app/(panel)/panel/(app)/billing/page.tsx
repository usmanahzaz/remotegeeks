import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/panel/forms';
import { StatusPill } from '@/components/panel/StatusPill';
import { PRODUCT_LABEL } from '@/components/panel/ui';
import { PayNow } from '@/components/panel/PayButtons';
import { formatUsd } from '@/lib/pricing/rules';
import { openBillingPortal } from '@/lib/billing/actions';
import { formatMoney, isStripeConfigured, toCents } from '@/lib/billing/stripe';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import type { Plan } from '@/cms/payload-types';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Billing & Payments' };

const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** Where each product's plan or mailbox count is changed (Stripe's own plan switcher only covers web and cloud hosting). */
function manageHref(svc: { product: string; domain?: string | null }) {
  if (svc.product === 'launchpad') return '/panel/launchpad/plans';
  if ((svc.product === 'email' || svc.product === 'workspace') && svc.domain) return `/panel/${svc.product}/${encodeURIComponent(svc.domain)}`;
  return null;
}

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ portal?: string; updated?: string }> }) {
  const sp = await searchParams;
  const { customer, organisation, role } = await requirePanel();
  const canPay = role === 'owner' || role === 'billing';
  const payload = await getPayloadClient();

  if (!canPay) {
    return (
      <>
        <h1 className={`enter ${s.pageTitle}`}>Billing &amp; Payments</h1>
        <Notice tone="info">Billing is visible to owners and billing members of {organisation.name}.</Notice>
      </>
    );
  }

  // Queried as the customer, so access rules apply
  const [{ docs: services }, { docs: invoices }] = await Promise.all([
    payload.find({ collection: 'services', where: { organisation: { equals: organisation.id } }, sort: '-createdAt', depth: 1, limit: 50, user: customer, overrideAccess: false }),
    payload.find({ collection: 'invoices', where: { organisation: { equals: organisation.id }, status: { not_equals: 'draft' } }, sort: '-issuedAt', limit: 24, user: customer, overrideAccess: false }),
  ]);
  const { docs: orders } = await payload.find({ collection: 'orders', where: { organisation: { equals: organisation.id }, status: { not_equals: 'cancelled' } }, sort: '-createdAt', limit: 30, depth: 0, overrideAccess: true });
  const unpaid = orders.filter((o) => o.status === 'awaiting_payment');
  const due = invoices.filter((i) => i.status === 'open').reduce((sum, i) => sum + (i.amountDue ?? 0), 0) + toCents(unpaid.reduce((sum, o) => sum + o.total, 0));
  const portalReady = isStripeConfigured() && !!organisation.stripeCustomerId;
  const nextRenewal = services.filter((x) => x.currentPeriodEnd && !x.cancelAtPeriodEnd && x.status !== 'cancelled').map((x) => x.currentPeriodEnd!).sort()[0];

  return (
    <>
      {sp.portal === 'unavailable' && <Notice tone="info">Billing management opens after your first order.</Notice>}
      {sp.updated && <Notice tone="ok">Your subscription has been updated. Changes can take a moment to appear.</Notice>}
      <div className={`enter ${s.pageHead}`}>
        <div>
          <h1 className={s.pageTitle}>Billing &amp; Payments</h1>
          <p className={s.pageLead}>Subscriptions, invoices and payment methods for {organisation.name}.</p>
        </div>
        {portalReady && (
          <form action={openBillingPortal}>
            <input type="hidden" name="action" value="general" />
            <button className="btn btn--light btn--sm" type="submit"><Icon name="briefcase" size={15} />Payment methods &amp; details</button>
          </form>
        )}
      </div>

      <div className={`reveal-stagger is-visible ${s.stats}`}>
        <div className={`card ${s.stat}`}><span className={s.statLabel}>Balance due</span><span className={s.statValue}>{due ? formatMoney(due) : formatMoney(0)}</span><span className={s.statSub}>{due ? 'Pay from the orders or invoices below' : 'You’re all paid up'}</span></div>
        <div className={`card ${s.stat}`}><span className={s.statLabel}>Subscriptions</span><span className={s.statValue}>{services.filter((x) => x.status !== 'cancelled').length}</span><span className={s.statSub}>Active and in setup</span></div>
        <div className={`card ${s.stat}`}><span className={s.statLabel}>Next renewal</span><span className={s.statValue} style={{ fontSize: 24, paddingTop: 6 }}>{date(nextRenewal)}</span><span className={s.statSub}>{nextRenewal ? 'Charged to your saved card' : 'Nothing to renew yet'}</span></div>
      </div>

      <section className={`card enter ${s.panelCard}`} style={{ ['--delay' as string]: '100ms' }}>
        <div className={s.cardHead}><span className={s.cardTitle}>Subscriptions</span><Link href="/panel/domains" className="link-inline" style={{ fontSize: 14 }}>Add a service</Link></div>
        {services.length === 0 ? (
          <div className={s.empty}><p>No subscriptions yet. Register a domain or set up Premium Email to get started.</p><Link href="/panel/domains" className="btn btn--light btn--sm">Find a domain</Link></div>
        ) : (
          <div className={s.rows}>
            {services.map((svc) => {
              const plan = (svc.plan && typeof svc.plan === 'object' ? svc.plan : null) as Plan | null;
              const price = !plan ? null : svc.interval === 'year' && plan.yearlyPrice ? `${formatMoney(toCents(plan.yearlyPrice))}/yr` : `${formatMoney(toCents(plan.monthlyPrice))}/mo`;
              const live = svc.status !== 'cancelled' && !!svc.stripeSubscriptionId;
              return (
                <div key={svc.id} className={s.row}>
                  <span className={s.rowMain}>
                    <span className={s.rowTitle}>{svc.label}</span>
                    <span className={s.rowSub}>{[PRODUCT_LABEL[svc.product] ?? svc.product, plan?.name, price].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className={s.rowSub} style={{ minWidth: 150 }}>
                    {svc.status === 'cancelled' ? 'Ended' : svc.cancelAtPeriodEnd ? `Ends ${date(svc.currentPeriodEnd)}` : `Renews ${date(svc.currentPeriodEnd)}`}
                  </span>
                  <StatusPill status={svc.status} />
                  {live && portalReady && (
                    <span className={s.rowActions}>
                      {svc.product === 'web' || svc.product === 'cloud' ? (
                        <form action={openBillingPortal}><input type="hidden" name="action" value="change" /><input type="hidden" name="service" value={svc.id} /><button className="btn btn--light btn--sm" type="submit">Change plan</button></form>
                      ) : manageHref(svc) ? (
                        <Link href={manageHref(svc)!} className="btn btn--light btn--sm">{svc.product === 'launchpad' ? 'Change plan' : 'Manage'}</Link>
                      ) : null}
                      {!svc.cancelAtPeriodEnd && <form action={openBillingPortal}><input type="hidden" name="action" value="cancel" /><input type="hidden" name="service" value={svc.id} /><button className="btn btn--light btn--sm" type="submit" style={{ color: '#a1281f' }}>Cancel</button></form>}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className={`card enter ${s.panelCard}`} style={{ ['--delay' as string]: '130ms' }}>
        <div className={s.cardHead}><span className={s.cardTitle}>Orders &amp; receipts</span></div>
        {orders.length === 0 ? (
          <div className={s.cardBody} style={{ fontSize: 14, color: 'var(--muted)' }}>Your orders and renewals appear here.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className={s.table}>
              <thead><tr><th>Order</th><th>Date</th><th>Amount</th><th>Status</th><th /></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td style={{ fontWeight: 500 }}><Link href={`/panel/orders/${o.reference}`} className="link-inline">{o.reference}</Link>{o.staffNotes?.includes('renewal') ? <span className="muted" style={{ fontSize: 12 }}> · renewal</span> : null}</td>
                    <td>{date(o.createdAt)}</td>
                    <td className={s.money}>{formatUsd(o.total)}</td>
                    <td><StatusPill status={o.status} /></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {o.status === 'awaiting_payment' ? <PayNow reference={o.reference} variant="dark" /> : o.paidAt ? <Link href={`/panel/orders/${o.reference}/receipt`} className="link-inline" style={{ fontSize: 13 }}>Receipt</Link> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={`card enter ${s.panelCard}`} style={{ ['--delay' as string]: '160ms' }}>
        <div className={s.cardHead}><span className={s.cardTitle}>Invoices</span></div>
        {invoices.length === 0 ? (
          <div className={s.cardBody} style={{ fontSize: 14, color: 'var(--muted)' }}>Invoices appear here after your first payment.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className={s.table}>
              <thead><tr><th>Invoice</th><th>Date</th><th>Amount</th><th>Status</th><th /></tr></thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td style={{ fontWeight: 500 }}>{inv.number ?? '—'}</td>
                    <td>{date(inv.issuedAt)}</td>
                    <td className={s.money}>{formatMoney(inv.total ?? 0, inv.currency ?? 'usd')}{inv.tax ? <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}> incl. {formatMoney(inv.tax, inv.currency ?? 'usd')} tax</span> : null}</td>
                    <td><StatusPill status={inv.status ?? 'draft'} /></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {inv.hostedInvoiceUrl && <a href={inv.hostedInvoiceUrl} target="_blank" rel="noreferrer" className="link-inline" style={{ fontSize: 13 }}>{inv.status === 'open' ? 'Pay now' : 'View'}</a>}
                      {inv.invoicePdf && <> · <a href={inv.invoicePdf} className="link-inline" style={{ fontSize: 13 }}>PDF</a></>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
