'use client';

import { goPay } from '@/components/pay/pay';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { addCardForUpgrade, cancelPendingDowngrade, changeLaunchpadPlan, setLaunchpadCancellation, startLaunchpadCheckout } from '@/lib/launchpad/billing-actions';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

export type PlanCard = {
  slug: string; name: string; blurb: string; monthly: number; yearly: number | null; featured: boolean;
  lines: string[]; overage: string | null;
};

const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);

export function PlanPicker({ plans, current, canPay, billingOn, cancelAt, pendingPlan, comingSoon = false, picked = null, newCard = null, retry = null }: {
  /** A card just added after a declined payment, e.g. "Visa ending 4242". */
  newCard?: string | null;
  /** The upgrade that was declined, offered again once a new card is saved. */
  retry?: { slug: string; interval: 'month' | 'year' } | null;
  /** The plan chosen on the website before signing up: shown first, one click from payment. */
  picked?: { slug: string; interval: 'month' | 'year' } | null;
  plans: PlanCard[];
  current: { slug: string; interval: 'month' | 'year'; perMonth: number } | null;
  canPay: boolean;
  billingOn: boolean;
  /** Plans can't be bought yet (live site before real servers are connected). */
  comingSoon?: boolean;
  cancelAt: string | null;
  pendingPlan: string | null;
}) {
  const router = useRouter();
  const [interval, setInterval] = useState<'month' | 'year'>(retry?.interval ?? current?.interval ?? picked?.interval ?? 'month');
  const pickedPlan = picked ? plans.find((x) => x.slug === picked.slug) ?? null : null;
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The upgrade a declined card stopped: offered again with another card
  const [declined, setDeclined] = useState<{ slug: string; interval: 'month' | 'year' } | null>(null);
  const [retryPlan, setRetryPlan] = useState(retry ? plans.find((x) => x.slug === retry.slug && !(x.slug === current?.slug && retry.interval === current?.interval)) ?? null : null);

  const choose = (plan: PlanCard) => start(async () => {
    setError(null); setNotice(null); setDeclined(null);
    if (!current) {
      const r = await startLaunchpadCheckout(plan.slug, interval);
      if (!r.ok) return setError(r.error);
      await goPay(r.url);
      return;
    }
    const target = interval === 'year' && plan.yearly ? plan.yearly / 12 : plan.monthly;
    const down = target < current.perMonth && !(interval === 'year' && current.interval === 'month');
    if (down && !confirm(`Switch to ${plan.name} at the end of your current period? You keep your current plan until then.`)) return;
    if (!down && !confirm(`Upgrade to ${plan.name} now? You’ll be charged the prorated difference today.`)) return;
    const r = await changeLaunchpadPlan(plan.slug, interval);
    if (!r.ok) {
      if (r.declined) setDeclined({ slug: plan.slug, interval });
      return setError(r.error);
    }
    setRetryPlan(null);
    setNotice(r.when === 'now' ? `You’re on ${plan.name} now. Your new limits apply straight away.` : `${plan.name} starts at the end of your current period.`);
    if (newCard || retry) router.replace('/panel/launchpad/plans'); // drop the card details from the address
    else router.refresh();
  });

  const tryAnotherCard = () => declined && start(async () => {
    const r = await addCardForUpgrade(declined.slug, declined.interval);
    if (!r.ok) return setError(r.error);
    await goPay(r.url);
  });

  const hasYearly = plans.some((x) => x.yearly);
  return (
    <div className={s.panelBody} style={{ padding: 0, gap: 16 }}>
      {error && (
        <div className={`${p.notice} ${p.noticeError}`} role="alert" style={declined ? { flexWrap: 'wrap', alignItems: 'center' } : undefined}>
          <Icon name="close" size={16} />
          <span style={declined ? { flex: '1 1 260px' } : undefined}>{error}{declined ? ' Try another card and we’ll bring you straight back to finish the upgrade.' : ''}</span>
          {declined && <button type="button" className="btn btn--dark btn--sm" disabled={pending} onClick={tryAnotherCard}>{pending ? <span className={p.spinner} /> : null} Use another card</button>}
        </div>
      )}
      {newCard && !notice && <div className={`${p.notice} ${p.noticeOk}`} role="status"><Icon name="check" size={16} />{newCard} is saved and will be used for your payments from now on.</div>}
      {retryPlan && canPay && billingOn && !notice && (
        <div className={`card ${s.pickedPlan}`}>
          <span><strong>Finish upgrading to {retryPlan.name}</strong><small>You’ll be charged the prorated difference today with your new card.</small></span>
          <button type="button" className="btn btn--dark" disabled={pending} onClick={() => choose(retryPlan)}>{pending ? <span className={p.spinner} /> : null} Upgrade to {retryPlan.name} now</button>
        </div>
      )}
      {notice && <div className={`${p.notice} ${p.noticeOk}`} role="status"><Icon name="check" size={16} />{notice}</div>}
      {comingSoon && <div className={`${p.notice} ${p.noticeInfo}`}><Icon name="rocket" size={16} />Launchpad plans open soon. Compare them here; we’ll email you as soon as you can subscribe and start deploying.</div>}
      {!billingOn && !comingSoon && <div className={`${p.notice} ${p.noticeInfo}`}><Icon name="briefcase" size={16} />Online payment for Launchpad isn’t switched on yet. Plans are shown so you can compare them.</div>}
      {pickedPlan && canPay && billingOn && (
        <div className={`card ${s.pickedPlan}`}>
          <span><strong>You picked {pickedPlan.name}</strong><small>{usd(interval === 'year' && pickedPlan.yearly ? pickedPlan.yearly : pickedPlan.monthly)} {interval === 'year' && pickedPlan.yearly ? 'a year' : 'a month'} · {pickedPlan.lines[0]}</small></span>
          <button type="button" className="btn btn--dark" disabled={pending} onClick={() => choose(pickedPlan)}>{pending ? <span className={p.spinner} /> : null} Continue to payment</button>
        </div>
      )}
      {hasYearly && (
        <div className={s.seg} role="group" aria-label="Billing period" style={{ alignSelf: 'flex-start' }}>
          <button type="button" aria-pressed={interval === 'month'} onClick={() => setInterval('month')}>Monthly</button>
          <button type="button" aria-pressed={interval === 'year'} onClick={() => setInterval('year')}>Yearly</button>
        </div>
      )}
      <div className={s.planGrid}>
        {plans.map((plan) => {
          const isCurrent = current?.slug === plan.slug && current.interval === (interval === 'year' && plan.yearly ? 'year' : 'month');
          const price = interval === 'year' && plan.yearly ? plan.yearly / 12 : plan.monthly;
          const isPending = pendingPlan === plan.slug;
          return (
            <div key={plan.slug} className={`card ${s.planCard} ${(pickedPlan ? pickedPlan.slug === plan.slug : plan.featured) ? s.planFeatured : ''} ${isCurrent ? s.planCurrent : ''}`}>
              <div className={s.planTop}><strong>{plan.name}</strong>{isCurrent ? <span className={`${s.status} ${s.s_live}`}><span className={s.statusDot} />Your plan</span> : pickedPlan?.slug === plan.slug ? <span className={s.tagSoft}>Your pick</span> : plan.featured ? <span className={s.tagSoft}>Most popular</span> : null}</div>
              <p className="muted" style={{ fontSize: 13.5 }}>{plan.blurb}</p>
              <div className={s.planPrice}>{usd(Math.round(price * 100) / 100)}<small>/mo{interval === 'year' && plan.yearly ? ', billed yearly' : ''}</small></div>
              <ul className={s.planLines}>{plan.lines.map((l) => <li key={l}><Icon name="check" size={14} stroke="var(--accent)" />{l}</li>)}</ul>
              {plan.overage && <p className={p.fieldHint}>{plan.overage}</p>}
              {canPay && billingOn && (isPending
                ? <span className="muted" style={{ fontSize: 13 }}>Starts at the end of this period</span>
                : !isCurrent && <button type="button" className={`btn btn--sm ${(pickedPlan ? pickedPlan.slug === plan.slug : plan.featured) ? 'btn--dark' : 'btn--light'}`} disabled={pending} onClick={() => choose(plan)}>{current ? (price > current.perMonth ? 'Upgrade' : 'Switch') : 'Choose'} {plan.name}</button>)}
            </div>
          );
        })}
      </div>
      {current && canPay && billingOn && (
        <div className={s.domainBox} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pendingPlan && <span style={{ fontSize: 14 }}>A change to <strong>{plans.find((x) => x.slug === pendingPlan)?.name ?? pendingPlan}</strong> is scheduled for the end of this period. <button type="button" className={p.linkBtn} disabled={pending} onClick={() => start(async () => { const r = await cancelPendingDowngrade(); if (!r.ok) setError(r.error); router.refresh(); })}>Keep my current plan</button></span>}
          {cancelAt ? (
            <span style={{ fontSize: 14 }}>Your plan ends on <strong>{cancelAt}</strong>. Your apps keep running until then. <button type="button" className={p.linkBtn} disabled={pending} onClick={() => start(async () => { const r = await setLaunchpadCancellation(false); if (!r.ok) setError(r.error); router.refresh(); })}>Keep my plan</button></span>
          ) : (
            <span style={{ fontSize: 14 }} className="muted">Cancel any time: your apps keep running until the end of the period, then they’re paused and your data is kept for a while. <button type="button" className={p.linkBtn} style={{ color: '#a1281f' }} disabled={pending} onClick={() => confirm('Cancel Launchpad at the end of this period?') && start(async () => { const r = await setLaunchpadCancellation(true); if (!r.ok) setError(r.error); router.refresh(); })}>Cancel plan</button></span>
          )}
        </div>
      )}
    </div>
  );
}
