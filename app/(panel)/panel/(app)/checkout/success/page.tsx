import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { fulfilCheckoutSession } from '@/lib/billing/fulfil';
import { isStripeConfigured } from '@/lib/billing/stripe';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Payment received' };

/** Stripe sends people here after paying. We fulfil right away rather than waiting for the webhook. */
export default async function CheckoutSuccessPage({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams;
  const { organisation } = await requirePanel();
  const payload = await getPayloadClient();

  let service = null;
  let failed = false;
  if (session_id && isStripeConfigured()) {
    try {
      service = await fulfilCheckoutSession(payload, session_id);
      // Never show another organisation's order
      const orgId = service && (typeof service.organisation === 'object' ? service.organisation.id : service.organisation);
      if (service && orgId !== organisation.id) service = null;
    } catch (err) {
      payload.logger.error({ err }, 'checkout success fulfilment failed');
      failed = true;
    }
  }

  return (
    <section className={`card enter ${s.success}`} style={{ maxWidth: 560, margin: '24px auto 0' }}>
      {service ? (
        <>
          <span className={s.successIcon}><Icon name="check" size={26} strokeWidth={2.4} /></span>
          <h1 className={s.pageTitle}>Thank you — payment received.</h1>
          <p className="muted" style={{ lineHeight: 1.6 }}>
            <strong style={{ color: 'var(--ink)' }}>{service.label}</strong> is being set up. We’ll email you when it’s ready, and your receipt is in Billing.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
            <Link href="/panel" className="btn btn--dark">Go to overview</Link>
            <Link href="/panel/billing" className="btn btn--light">View billing</Link>
          </div>
        </>
      ) : (
        <>
          <span className={s.emptyIcon}><Icon name="backup" size={20} stroke="var(--accent)" /></span>
          <h1 className={s.pageTitle}>{failed ? 'We’re confirming your payment.' : 'Payment is still processing.'}</h1>
          <p className="muted" style={{ lineHeight: 1.6 }}>This usually takes a few seconds. Your service will appear on your overview as soon as Stripe confirms — no need to pay again.</p>
          <Link href="/panel" className="btn btn--light">Go to overview</Link>
        </>
      )}
    </section>
  );
}
