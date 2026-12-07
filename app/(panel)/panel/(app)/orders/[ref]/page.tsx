import { Conversion } from '@/components/tracking/Tracking';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AutoRefresh } from '@/components/panel/AutoRefresh';
import { Notice } from '@/components/panel/forms';
import { PayNow } from '@/components/panel/PayButtons';
import { StatusPill } from '@/components/panel/StatusPill';
import { PageHead, Section, formatDate } from '@/components/panel/ui';
import { confirmOrderPayment } from '@/lib/domains/actions';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { formatUsd } from '@/lib/pricing/rules';
import type { OrderItem } from '@/cms/payload-types';
import s from '@/components/domains/domains.module.css';

export const metadata = { title: 'Order' };

/** Payment → Setting up → Ready, for each item. */
function steps(i: OrderItem): { label: string; state: 'done' | 'now' | 'todo' | 'bad' }[] {
  const paid = i.status !== 'awaiting_payment' && i.status !== 'cancelled';
  const ready = i.status === 'completed';
  const bad = i.status === 'failed' || i.status === 'refunded' || i.status === 'cancelled';
  return [
    { label: paid ? 'Payment received' : 'Waiting for payment', state: paid ? 'done' : bad ? 'bad' : 'now' },
    { label: i.kind === 'email_new' ? 'Setting up email' : i.kind === 'workspace_new' ? 'Setting up Google Workspace' : i.kind.endsWith('_renew') ? 'Renewing' : i.kind === 'domain_transfer' ? (i.status === 'waiting_customer' ? 'Waiting for the registry' : 'Transferring') : 'Registering', state: ready ? 'done' : bad ? 'bad' : paid ? 'now' : 'todo' },
    { label: 'Ready', state: ready ? 'done' : 'todo' },
  ];
}

export default async function OrderPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ paid?: string; cancelled?: string }> }) {
  const { ref } = await params;
  const { paid, cancelled } = await searchParams;
  const { organisation } = await requirePanel();
  const payload = await getPayloadClient();
  if (paid === '1') await confirmOrderPayment(ref).catch(() => {}); // webhook may still be on its way

  const { docs } = await payload.find({ collection: 'orders', where: { reference: { equals: ref }, organisation: { equals: organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  const order = docs[0];
  if (!order) notFound();
  const { docs: items } = await payload.find({ collection: 'order-items', where: { order: { equals: order.id } }, sort: 'id', limit: 50, depth: 0, overrideAccess: true });
  const busy = order.status === 'processing' || (order.status === 'awaiting_payment' && paid === '1');

  return (
    <>
      <AutoRefresh active={busy} />
      {paid === '1' && order.paidAt && <Conversion kind="purchase" id={`order-${order.reference}`} value={order.total} currency="USD" />}
      <PageHead
        title={order.status === 'completed' ? 'You’re all set' : order.status === 'awaiting_payment' ? 'Waiting for payment' : order.status === 'attention' ? 'We hit a snag' : 'Setting things up'}
        lead={<>Order {order.reference} · {formatUsd(order.total)} · {formatDate(order.createdAt)}</>}
        action={<StatusPill status={order.status} />}
      />
      {cancelled && order.status === 'awaiting_payment' && <Notice tone="info">Payment was cancelled — nothing was charged. You can pay whenever you’re ready.</Notice>}
      {order.status === 'awaiting_payment' && paid !== '1' && (
        <div className={`enter ${s.payBar}`}>
          <span>This order is waiting for payment.</span>
          <PayNow reference={order.reference} label={`Pay ${formatUsd(order.total)}`} />
        </div>
      )}
      {paid === 'test' && <Notice tone="info">Test payment — no card was charged. Real payments start once Stripe is connected.</Notice>}
      {order.status === 'attention' && <Notice tone="error">Part of this order couldn’t be completed. Our team has been told and will contact you — you won’t be charged for anything we can’t deliver.</Notice>}

      <Section title="Progress" delay={60}>
        <div className={s.progress}>
          {items.map((i) => (
            <div key={i.id} className={s.item}>
              <div className={s.itemHead}>
                <strong>{i.kind === 'email_new' ? `Premium Email · ${i.label} · ${i.quantity} mailbox${(i.quantity ?? 1) > 1 ? 'es' : ''}` : i.kind === 'workspace_new' ? `Google Workspace · ${i.label} · ${i.quantity} user${(i.quantity ?? 1) > 1 ? 's' : ''}` : i.label}</strong>
                {i.status === 'completed'
                  ? <Link href={i.kind.startsWith('workspace') ? `/panel/workspace/${i.label}` : i.kind.startsWith('email') ? `/panel/email/${i.label}` : `/panel/domains/${i.label}`} className="btn btn--light btn--sm">{i.kind.startsWith('workspace') ? 'Set up Google Workspace' : i.kind.startsWith('email') ? 'Set up mailboxes' : 'Manage domain'}</Link>
                  : <StatusPill status={i.status} />}
              </div>
              <div className={s.steps}>
                {steps(i).map((st) => (
                  <div key={st.label} className={`${s.stepItem} ${st.state === 'done' ? s.stepDone : st.state === 'now' ? s.stepNow : st.state === 'bad' ? s.stepBad : ''}`}>
                    <i />{st.label}
                  </div>
                ))}
              </div>
              {i.status !== 'completed' && i.statusNote && <span className={s.itemNote}>{i.statusNote}</span>}
            </div>
          ))}
        </div>
      </Section>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {order.paidAt && <Link href={`/panel/orders/${order.reference}/receipt`} className="btn btn--light btn--sm">Receipt</Link>}
        {items.every((i) => i.kind.startsWith('workspace'))
          ? <Link href="/panel/workspace" className="btn btn--light btn--sm">Back to Google Workspace</Link>
          : items.every((i) => i.kind.startsWith('email'))
          ? <Link href="/panel/email" className="btn btn--light btn--sm">Back to Premium Email</Link>
          : <Link href="/panel/domains" className="btn btn--light btn--sm">Back to domains</Link>}
      </div>
    </>
  );
}
