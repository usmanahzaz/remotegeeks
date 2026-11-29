import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PrintButton } from '@/components/panel/PayButtons';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { formatUsd } from '@/lib/pricing/rules';
import r from './receipt.module.css';

export const metadata = { title: 'Receipt' };

const KIND: Record<string, string> = {
  domain_register: 'Domain registration',
  domain_transfer: 'Domain transfer (includes 1 year)',
  domain_renew: 'Domain renewal',
  email_new: 'Premium Email',
  email_renew: 'Premium Email renewal',
  workspace_new: 'Google Workspace',
  workspace_renew: 'Google Workspace renewal',
};
const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

/** A printable receipt for a paid order (Stripe also emails its own invoice when payments are live). */
export default async function ReceiptPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'orders', where: { reference: { equals: ref }, organisation: { equals: organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  const order = docs[0];
  if (!order) notFound();
  const { docs: items } = await payload.find({ collection: 'order-items', where: { order: { equals: order.id }, status: { not_equals: 'cancelled' } }, sort: 'id', limit: 50, depth: 0, overrideAccess: true });
  const refunded = items.reduce((sum, i) => sum + (i.refund?.refundedAmount ?? 0), 0);
  const a = organisation.billingAddress ?? {};
  const site = await payload.findGlobal({ slug: 'site-settings', overrideAccess: true }).catch(() => null) as { name?: string } | null;

  return (
    <>
      <div className={r.actions}>
        <Link href={`/panel/orders/${order.reference}`} className="link-arrow" style={{ fontSize: 14, color: 'var(--muted)' }}>← Back to order</Link>
        <PrintButton />
      </div>
      <article className={`card ${r.sheet}`}>
        <header className={r.head}>
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo.png" alt={site?.name ?? 'RemoteGeeks'} className={r.logo} />
          </div>
          <div className={r.meta}>
            <strong>{order.paidAt ? 'Receipt' : 'Order summary'}</strong>
            <span>{order.reference}</span>
            <span>{date(order.paidAt ?? order.createdAt)}</span>
          </div>
        </header>
        <section className={r.parties}>
          <div>
            <span className={r.label}>Billed to</span>
            <strong>{organisation.name}</strong>
            {organisation.billingEmail && <span>{organisation.billingEmail}</span>}
            {a.line1 && <span>{a.line1}{a.line2 ? `, ${a.line2}` : ''}</span>}
            {(a.city || a.postalCode) && <span>{[a.city, a.postalCode].filter(Boolean).join(' ')}</span>}
            {a.country && <span>{a.country}</span>}
            {organisation.taxId && <span>Tax ID: {organisation.taxId}</span>}
          </div>
          <div>
            <span className={r.label}>Status</span>
            <strong>{order.paidAt ? `Paid ${date(order.paidAt)}` : 'Not paid'}</strong>
            {refunded > 0 && <span>Refunded {formatUsd(refunded)}</span>}
          </div>
        </section>
        <table className={r.table}>
          <thead><tr><th>Item</th><th>Period</th><th>Amount</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td><strong>{i.label}</strong><span>{KIND[i.kind] ?? i.kind}{i.quantity && i.kind.startsWith('email') ? ` · ${i.quantity} mailbox${i.quantity > 1 ? 'es' : ''}` : ''}</span></td>
                <td>{i.kind.startsWith('email') ? 'Billing period' : `${i.years ?? 1} year${(i.years ?? 1) > 1 ? 's' : ''}`}</td>
                <td>{formatUsd(i.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={2}>Total (USD)</td><td>{formatUsd(order.total)}</td></tr>
            {refunded > 0 && <tr><td colSpan={2}>Refunded</td><td>−{formatUsd(refunded)}</td></tr>}
          </tfoot>
        </table>
        <p className={r.note}>{order.staffNotes?.startsWith('Test') ? 'Test order — no card was charged.' : 'Thank you for your business. Tax invoices are issued by Stripe and emailed to your billing address.'}</p>
      </article>
    </>
  );
}
