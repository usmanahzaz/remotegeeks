'use client';

import { useState } from 'react';
import { GW_PLAN_FEATURES, type GwIcon, type GwTier } from '@/lib/workspace/plans';
import x from './pricing.module.css';

/**
 * Google-style pricing table: users box, Google app icons, annual switch, plan columns with feature lists.
 * Prices come from the database (Pricing → Google Workspace plans); icons are Google's official ones.
 */
export type TablePlan = { slug: string; name: string; tier: GwTier | null; monthly: number; yearly: number | null; minUsers: number; featured: boolean };

const G = 'https://www.gstatic.com/images/branding/product/2x';
const GEMINI = 'https://www.gstatic.com/lamda/images/gemini_sparkle_v002_d4735304ff6292a690345.svg';
const ICON: Record<Exclude<GwIcon, 'check'>, string> = {
  storage: `${G}/drive_2020q4_48dp.png`,
  gmail: `${G}/gmail_2020q4_48dp.png`,
  gemini: GEMINI,
  meet: `${G}/meet_2020q4_48dp.png`,
  docs: `${G}/docs_2020q4_48dp.png`,
  calendar: `${G}/calendar_2020q4_48dp.png`,
  admin: `${G}/admin_2020q4_48dp.png`,
  chat: `${G}/chat_2020q4_48dp.png`,
};
const TOP = ['gmail_2020q4', 'calendar_2020q4', 'drive_2020q4', 'docs_2020q4', 'meet_2020q4'].map((n) => `${G}/${n}_48dp.png`);
const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
const short = (name: string) => name.replace(/^Business\s+/i, '');

export function PricingTable({ plans }: { plans: TablePlan[] }) {
  const minAll = Math.max(1, Math.min(...plans.map((p) => p.minUsers)));
  const [users, setUsers] = useState(minAll);
  const hasYearly = plans.some((p) => p.yearly != null);
  const [annual, setAnnual] = useState(false);
  const saveUpTo = Math.max(0, ...plans.filter((p) => p.yearly != null).map((p) => Math.round((1 - p.yearly! / (p.monthly * 12)) * 100)));
  const clamp = (n: number) => Math.max(minAll, Math.min(300, Math.round(n) || minAll));

  return (
    <div className={x.wrap}>
      <div className={x.bar}>
        <label className={x.users}>
          <span>Users</span>
          <span className={x.stepper}>
            <input type="number" min={minAll} max={300} value={users} onChange={(e) => setUsers(clamp(Number(e.target.value)))} aria-label="Number of users" />
            <span className={x.arrows}>
              <button type="button" onClick={() => setUsers((u) => clamp(u + 1))} aria-label="One more user">▴</button>
              <button type="button" onClick={() => setUsers((u) => clamp(u - 1))} aria-label="One fewer user" disabled={users <= minAll}>▾</button>
            </span>
          </span>
        </label>
        <span className={x.apps} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {TOP.map((src) => <img key={src} src={src} alt="" width={36} height={36} />)}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={GEMINI} alt="" width={34} height={34} />
        </span>
        {hasYearly && (
          <label className={x.annual}>
            <span><b>Annual</b>{saveUpTo > 0 && <> (<em>Save up to {saveUpTo}%</em> with yearly billing)</>}</span>
            <button type="button" role="switch" aria-checked={annual} aria-label="Annual billing" className={`${x.switch} ${annual ? x.switchOn : ''}`} onClick={() => setAnnual((a) => !a)}><i /></button>
          </label>
        )}
      </div>

      <div className={x.cards} style={{ ['--cols' as string]: plans.length }}>
        {plans.map((p) => {
          const yearly = annual && p.yearly != null;
          const perMonth = yearly ? p.yearly! / 12 : p.monthly;
          const save = p.yearly != null ? Math.round((1 - p.yearly / (p.monthly * 12)) * 100) : 0;
          const seats = Math.max(users, p.minUsers);
          const total = yearly ? p.yearly! * seats : p.monthly * seats;
          const features = p.tier ? GW_PLAN_FEATURES[p.tier] : null;
          const href = `/panel/workspace/new?plan=${p.slug}&seats=${seats}${yearly ? '&interval=year' : ''}`;
          return (
            <div key={p.slug} className={`${x.card} ${p.featured ? x.featured : ''}`}>
              <h3>{short(p.name)}</h3>
              <span className={x.badgeRow}>
                {yearly && save > 0 ? <span className={x.badge}>{save}% off with yearly billing</span> : p.featured ? <span className={x.badge}>Most popular</span> : null}
              </span>
              <div className={x.price}>
                <strong>{usd(Math.round(perMonth * 100) / 100)}</strong>
                {yearly && <s>{usd(p.monthly)}</s>}
              </div>
              <span className={x.unit}>/user/month</span>
              <a href={href} className={`${x.cta} ${p.featured ? x.ctaPrimary : ''}`}>Get started</a>
              <span className={x.total}>{usd(total)} {yearly ? 'per year' : 'per month'} for {seats} user{seats > 1 ? 's' : ''}</span>
              {features && (
                <div className={x.features}>
                  <b>{features.intro}</b>
                  <ul>
                    {features.items.map((f) => (
                      <li key={f.title + (f.sub ?? '')}>
                        {f.icon === 'check'
                          ? <span className={x.check} aria-hidden="true">✓</span>
                          // eslint-disable-next-line @next/next/no-img-element
                          : <img src={ICON[f.icon]} alt="" width={24} height={24} />}
                        <span><span className={f.sub && /^\d/.test(f.title) ? x.big : undefined}>{f.title}</span>{f.sub && <small>{f.sub}</small>}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className={x.fine}>Prices in USD per user, excluding taxes. Monthly plans can add or remove users any time; yearly plans are a one-year commitment.</p>
    </div>
  );
}
