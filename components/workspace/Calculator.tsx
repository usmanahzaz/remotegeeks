'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import x from './workspace.module.css';

/** Plan + users + billing period → live price, with a buy link that carries the choices into checkout. */
export type CalcPlan = { slug: string; name: string; monthly: number; yearly: number | null; minUsers: number; featured: boolean };

const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);

export function WorkspaceCalculator({ plans }: { plans: CalcPlan[] }) {
  const [slug, setSlug] = useState(plans.find((p) => p.featured)?.slug ?? plans[0]?.slug);
  const plan = plans.find((p) => p.slug === slug) ?? plans[0];
  const [users, setUsers] = useState(Math.max(5, plan?.minUsers ?? 1));
  const [yearly, setYearly] = useState(plans.some((p) => p.yearly != null));
  if (!plan) return null;
  const canYear = plan.yearly != null;
  const year = yearly && canYear;
  const perUserMonth = year ? plan.yearly! / 12 : plan.monthly;
  const monthTotal = perUserMonth * users;
  const saving = canYear ? Math.round((1 - plan.yearly! / (plan.monthly * 12)) * 100) : 0;
  const clamp = (n: number) => Math.max(plan.minUsers, Math.min(300, Math.round(n) || plan.minUsers));
  const href = `/panel/workspace/new?plan=${plan.slug}&seats=${users}${year ? '&interval=year' : ''}`;

  return (
    <div className={x.calc}>
      <div className={x.calcControls}>
        <div className={x.calcField}>
          <span className={x.calcLabel}>Plan</span>
          <div className={x.calcPlans} role="radiogroup" aria-label="Plan">
            {plans.map((p) => (
              <button key={p.slug} type="button" role="radio" aria-checked={p.slug === plan.slug} className={`${x.calcPlan} ${p.slug === plan.slug ? x.calcPlanOn : ''}`} onClick={() => { setSlug(p.slug); setUsers((u) => Math.max(u, p.minUsers)); }}>
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <div className={x.calcField}>
          <span className={x.calcLabel}>Users <b>{users}</b></span>
          <input type="range" min={plan.minUsers} max={100} value={Math.min(users, 100)} onChange={(e) => setUsers(clamp(Number(e.target.value)))} className={x.range} aria-label="Number of users" />
          <div className={x.calcStepper}>
            <button type="button" onClick={() => setUsers((u) => clamp(u - 1))} aria-label="One fewer user" disabled={users <= plan.minUsers}>−</button>
            <input type="number" value={users} min={plan.minUsers} max={300} onChange={(e) => setUsers(clamp(Number(e.target.value)))} aria-label="Users" />
            <button type="button" onClick={() => setUsers((u) => clamp(u + 1))} aria-label="One more user">+</button>
          </div>
        </div>
        {plans.some((p) => p.yearly != null) && (
          <div className={x.calcField}>
            <span className={x.calcLabel}>Billing</span>
            <div className={x.calcToggle} role="radiogroup" aria-label="Billing period">
              <button type="button" role="radio" aria-checked={!year} className={!year ? x.calcPlanOn : ''} onClick={() => setYearly(false)}>Monthly</button>
              <button type="button" role="radio" aria-checked={year} className={year ? x.calcPlanOn : ''} onClick={() => setYearly(true)} disabled={!canYear}>Yearly{saving > 0 && <small> save {saving}%</small>}</button>
            </div>
          </div>
        )}
      </div>
      <div className={x.calcResult}>
        <span className={x.calcLabel}>Your estimate</span>
        <div className={x.calcTotal}>{usd(monthTotal)}<small>/ month</small></div>
        <span className={x.calcSub}>{users} user{users > 1 ? 's' : ''} × {usd(perUserMonth)} per user / month{year ? `, billed ${usd(plan.yearly! * users)} yearly` : ', billed monthly'}</span>
        <ul className={x.calcIncl}>
          <li><Icon name="check" size={14} strokeWidth={2.6} />Business Gmail on your domain</li>
          <li><Icon name="check" size={14} strokeWidth={2.6} />DNS set up for you on RemoteGeeks DNS</li>
          <li><Icon name="check" size={14} strokeWidth={2.6} />Add users any time</li>
        </ul>
        <a href={href} className="btn btn--accent btn--block">Get {plan.name}<Icon name="arrow" size={15} className="arrow" /></a>
        <span className={x.calcFine}>Prices in USD, excluding any taxes. You can change users later.</span>
      </div>
    </div>
  );
}
