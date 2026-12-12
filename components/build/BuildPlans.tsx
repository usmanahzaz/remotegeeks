'use client';

import { goPay } from '@/components/pay/pay';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { startBuildCheckout, upgradeBuildPlan } from '@/lib/build/billing-actions';
import { BuildIcon, type BuildIconName } from './BuildIcon';
import ps from './plans.module.css';

export type BuildPlanCard = { slug: string; name: string; price: number; blurb: string; features: string[]; cta: string; featured: boolean };

const ICONS: Record<string, BuildIconName> = { 'build-basic': 'sparkle', 'build-starter': 'rocket', 'build-pro': 'bolt', 'build-business': 'briefcase', 'build-geeks': 'users' };
const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

/** The Build plans in the portal: buy one (Stripe Checkout), or move up from the current one. */
export function BuildPlans({ plans, current, canPay, billingOn, projectId, toBuild = false, picked = null }: {
  plans: BuildPlanCard[];
  /** The current plan's slug and price, or null */
  current: { slug: string; price: number } | null;
  canPay: boolean;
  billingOn: boolean;
  projectId: number | null;
  /** Back to /build after paying: an idea is waiting there */
  toBuild?: boolean;
  /** The plan chosen on the website: marked, scrolled to and focused */
  picked?: string | null;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const pickedBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const b = pickedBtn.current;
    if (!b) return;
    b.closest('article')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    b.focus({ preventScroll: true });
  }, []);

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
    await goPay(r.url);
    setBusy(null);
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
          const isPick = picked === p.slug;
          const lead = isPick || (!picked && p.featured && !current);
          return (
            <article key={p.slug} className={`card ${ps.plan} ${lead ? ps.featured : ''} ${mine ? ps.mine : ''}`}>
              <div className={ps.name}>
                <BuildIcon name={ICONS[p.slug] ?? 'sparkle'} size={18} />
                <h3>{p.name}</h3>
                {mine ? <span className={ps.badge}>Your plan</span> : isPick ? <span className={ps.badge}>Your pick</span> : p.featured && !current ? <span className={ps.badge}>Most popular</span> : null}
              </div>
              <p className={ps.price}>{money(p.price)} <span>/ month</span></p>
              <p className={ps.blurb}>{p.blurb}</p>
              <ul className={ps.list}>
                {p.features.map((f) => <li key={f}><Icon name="check" size={16} strokeWidth={2.2} />{f}</li>)}
              </ul>
              <button ref={isPick ? pickedBtn : undefined} type="button" className={`btn btn--sm ${lead ? 'btn--dark' : 'btn--light'} btn--block`} disabled={off} onClick={() => void choose(p.slug)}>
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
