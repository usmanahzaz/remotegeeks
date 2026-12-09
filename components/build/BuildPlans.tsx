'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { startBuildCheckout, upgradeBuildPlan } from '@/lib/build/billing-actions';
import { BuildIcon, type BuildIconName } from './BuildIcon';
import s from './build.module.css';
import ps from './plans.module.css';

export type BuildPlanCard = { slug: string; name: string; price: number; blurb: string; features: string[]; cta: string; featured: boolean };

const ICONS: Record<string, BuildIconName> = { 'build-basic': 'sparkle', 'build-starter': 'rocket', 'build-pro': 'bolt', 'build-business': 'briefcase', 'build-geeks': 'users' };
const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

/** The Build plans in the portal: buy one (Stripe Checkout), or move up from the current one. */
export function BuildPlans({ plans, current, canPay, billingOn, projectId, toBuild = false }: {
  plans: BuildPlanCard[];
  /** The current plan's slug and price, or null */
  current: { slug: string; price: number } | null;
  canPay: boolean;
  billingOn: boolean;
  projectId: number | null;
  /** Back to /build after paying: an idea is waiting there */
  toBuild?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const choose = async (slug: string) => {
    setBusy(slug);
    setError('');
    setDone('');
    if (current) {
      const r = await upgradeBuildPlan(slug).catch(() => null);
      setBusy(null);
      if (!r?.ok) { setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
      setDone('Done: your plan is upgraded and this month’s extra messages are added.');
      window.location.reload();
      return;
    }
    const r = await startBuildCheckout(slug, projectId, toBuild).catch(() => null);
    if (!r?.ok) { setBusy(null); setError(r?.error ?? 'We couldn’t reach the server. Try again.'); return; }
    window.location.href = r.url;
  };

  const label = (p: BuildPlanCard) => {
    if (busy === p.slug) return current ? 'Upgrading…' : 'Opening checkout…';
    if (current?.slug === p.slug) return 'Your plan';
    if (current && p.price < current.price) return 'Contact us to move down';
    if (current) return `Upgrade to ${p.name}`;
    return p.cta;
  };

  return (
    <div className={ps.wrap}>
      {!billingOn && <p className={ps.notice}><Icon name="briefcase" size={16} />Online payment isn’t switched on here yet. Plans are shown so you can compare them.</p>}
      {billingOn && !canPay && <p className={ps.notice}><Icon name="lock" size={16} />Only account owners and billing members can choose a plan.</p>}
      {error && <p className={`${ps.notice} ${ps.warn}`} role="alert">{error}</p>}
      {done && <p className={ps.notice} role="status">{done}</p>}
      <div className={ps.grid}>
        {plans.map((p) => {
          const mine = current?.slug === p.slug;
          const off = !billingOn || !canPay || !!busy || mine || (!!current && p.price < current.price);
          return (
            <article key={p.slug} className={`card ${s.plan} ${p.featured && !current ? s.planFeatured : ''} ${mine ? ps.mine : ''}`}>
              <div className={s.planName}>
                <BuildIcon name={ICONS[p.slug] ?? 'sparkle'} size={18} />
                <h3>{p.name}</h3>
                {mine ? <span className={s.planBadge}>Your plan</span> : p.featured && !current ? <span className={s.planBadge}>Most popular</span> : null}
              </div>
              <p className={s.planPrice}>{money(p.price)} <span>/ month</span></p>
              <p className={ps.blurb}>{p.blurb}</p>
              <ul className={s.planList}>
                {p.features.map((f) => <li key={f}><Icon name="check" size={16} strokeWidth={2.2} />{f}</li>)}
              </ul>
              <button type="button" className={`btn btn--sm ${p.featured && !current ? 'btn--dark' : 'btn--light'} btn--block`} disabled={off} onClick={() => void choose(p.slug)}>
                {label(p)}
              </button>
            </article>
          );
        })}
      </div>
      <p className={ps.small}>Prices in US dollars, billed monthly; tax added where it applies. Cancel any time from Billing: your plan runs to the end of the month you paid for. Unused plan messages don’t carry over; top-up messages do, while your plan lasts.</p>
    </div>
  );
}
