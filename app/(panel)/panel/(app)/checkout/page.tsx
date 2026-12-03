import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { CheckoutForm } from '@/components/panel/billing';
import { Notice } from '@/components/panel/forms';
import { getCatalog } from '@/lib/billing/catalog';
import { formatMoney, isStripeConfigured, toCents } from '@/lib/billing/stripe';
import { requirePanel } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Order' };

type Props = { searchParams: Promise<{ plan?: string; interval?: string; cancelled?: string }> };

export default async function CheckoutPage({ searchParams }: Props) {
  const sp = await searchParams;
  const { organisation, role } = await requirePanel();
  const plan = (await getCatalog()).find((p) => p.slug === sp.plan);
  // Launchpad plans are bought from the Launchpad section of the portal (milestone 4), not this generic checkout
  if (!plan || plan.product === 'launchpad') notFound();

  const hasYearly = !!plan.yearlyPrice;
  const interval = sp.interval === 'year' && hasYearly ? 'year' : 'month';
  const perMonth = interval === 'year' ? Math.round(toCents(plan.yearlyPrice!) / 12) : toCents(plan.monthlyPrice);
  const savePct = hasYearly ? Math.round((1 - plan.yearlyPrice! / (plan.monthlyPrice * 12)) * 100) : 0;
  const href = (i: 'month' | 'year') => `/panel/checkout?plan=${plan.slug}&interval=${i}`;
  const productName = plan.product === 'web' ? 'Web Hosting' : 'Cloud Hosting';

  const disabled =
    role !== 'owner' && role !== 'billing' ? 'Only owners and billing members can buy services for this organisation.'
    : !isStripeConfigured() ? 'Online payments aren’t switched on yet. Please contact our team to order.'
    : undefined;

  return (
    <>
      <div className={`enter ${s.pageHead}`}>
        <div>
          <h1 className={s.pageTitle}>Order {productName}</h1>
          <p className={s.pageLead}>For {organisation.name}. <Link href={plan.product === 'web' ? '/web-hosting#plans' : '/cloud-hosting#pricing'} className="link-inline">Compare plans</Link></p>
        </div>
      </div>
      {sp.cancelled && <Notice tone="info">Payment cancelled — nothing was charged. You can try again whenever you’re ready.</Notice>}

      <div className={s.checkout}>
        <section className={`card enter ${s.summary}`} style={{ ['--delay' as string]: '80ms' }}>
          <div className={s.summaryHead}>
            <div>
              <span className="eyebrow">{productName}</span>
              <h2 style={{ font: '400 28px/1.15 var(--font-display)', letterSpacing: '-0.02em', marginTop: 6 }}>{plan.name}</h2>
              <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>{plan.blurb}</p>
            </div>
            {plan.featured && <span className="badge">Most popular</span>}
          </div>
          {hasYearly && (
            <nav className={s.intervalTabs} aria-label="Billing period">
              <Link href={href('year')} aria-current={interval === 'year'} replace scroll={false}>Yearly{savePct > 0 && <span className={s.save}>−{savePct}%</span>}</Link>
              <Link href={href('month')} aria-current={interval === 'month'} replace scroll={false}>Monthly</Link>
            </nav>
          )}
          <div key={interval} className="fade-in">
            <div className={s.summaryPrice}>{formatMoney(perMonth)}<small>/mo{plan.usageBased ? ' + usage' : ''}</small></div>
            <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
              {interval === 'year' ? `${formatMoney(toCents(plan.yearlyPrice!))} billed yearly` : 'Billed monthly'} · plus tax where it applies
            </p>
          </div>
          <ul className="check-list" style={{ borderTop: '1px solid var(--line)', paddingTop: 18 }}>
            {plan.features.map((f) => <li key={f} style={{ fontSize: 14 }}>{!f.trim().endsWith(':') && <Icon name="check" stroke="var(--accent)" strokeWidth={2.2} />}{f}</li>)}
          </ul>
        </section>

        <section className={`card enter ${s.summary}`} style={{ ['--delay' as string]: '140ms' }}>
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{plan.product === 'web' ? 'Your website' : 'Your project'}</h2>
          <CheckoutForm plan={plan.slug} interval={interval} product={plan.product} disabled={disabled} />
        </section>
      </div>
    </>
  );
}
